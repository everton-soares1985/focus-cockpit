use rusqlite::{params, Connection, ErrorCode};

const INITIAL_MIGRATION: &str = include_str!("../../migrations/01_initial.sql");
const DOMAIN_RULES_MIGRATION: &str = include_str!("../../migrations/02_domain_rules.sql");
const WRITE_SAFETY_MIGRATION: &str = include_str!("../../migrations/03_write_safety.sql");
const BOOKS_MIGRATION: &str = include_str!("../../migrations/04_books.sql");
const JOURNAL_MIGRATION: &str = include_str!("../../migrations/05_daily_journal.sql");
const OPPORTUNITIES_MIGRATION: &str = include_str!("../../migrations/06_opportunities.sql");

fn migrated_database() -> Connection {
    let connection = database_with_journal();
    connection
        .execute_batch(OPPORTUNITIES_MIGRATION)
        .expect("apply opportunities migration");
    connection
}

fn database_with_journal() -> Connection {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    connection
        .execute_batch(INITIAL_MIGRATION)
        .expect("apply initial migration");
    connection
        .execute_batch(DOMAIN_RULES_MIGRATION)
        .expect("apply domain migration");
    connection
        .execute_batch(WRITE_SAFETY_MIGRATION)
        .expect("apply write safety migration");
    connection
        .execute_batch(BOOKS_MIGRATION)
        .expect("apply books migration");
    connection
        .execute_batch(JOURNAL_MIGRATION)
        .expect("apply journal migration");
    connection
}

fn insert_project(connection: &Connection, id: &str, lane: &str) {
    connection
        .execute(
            "INSERT INTO projects (
                id, name, lane, status, archived, created_at, updated_at
             ) VALUES (?1, ?2, ?3, 'Ativo', 0, datetime('now'), datetime('now'))",
            params![id, format!("Project {id}"), lane],
        )
        .expect("insert project");
}

#[test]
fn migrations_create_expected_schema_and_empty_focus_slots() {
    let connection = migrated_database();
    let table_count: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master
             WHERE type = 'table'
               AND name IN (
                 'projects', 'focus_slots', 'weekly_priorities', 'plan_items',
                 'plan_notes', 'courses', 'credentials', 'shortcuts', 'books',
                 'journal_entries', 'opportunities'
               )",
            [],
            |row| row.get(0),
        )
        .expect("count tables");
    let slot_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM focus_slots", [], |row| row.get(0))
        .expect("count focus slots");

    assert_eq!(table_count, 11);
    assert_eq!(slot_count, 2);
}

#[test]
fn opportunities_migration_preserves_existing_journal_and_starts_empty() {
    let connection = database_with_journal();
    connection
        .execute(
            "INSERT INTO journal_entries (id, entry_date, summary, content_md, created_at, updated_at)
             VALUES ('sample', '2026-12-15', 'Resumo', '## Texto original', 'old', 'old')",
            [],
        )
        .expect("insert existing journal entry");

    connection
        .execute_batch(OPPORTUNITIES_MIGRATION)
        .expect("apply opportunities migration");

    let content: String = connection
        .query_row(
            "SELECT content_md FROM journal_entries WHERE id = 'sample'",
            [],
            |row| row.get(0),
        )
        .unwrap();
    let count: i64 = connection
        .query_row("SELECT COUNT(*) FROM opportunities", [], |row| row.get(0))
        .unwrap();
    assert_eq!(content, "## Texto original");
    assert_eq!(count, 0);
}

#[test]
fn domain_migration_preserves_existing_rows() {
    let connection = Connection::open_in_memory().expect("open in-memory sqlite");
    connection
        .execute_batch(INITIAL_MIGRATION)
        .expect("apply initial migration");
    insert_project(&connection, "existing-project", "A");

    connection
        .execute_batch(DOMAIN_RULES_MIGRATION)
        .expect("apply domain migration");

    let project_count: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM projects WHERE id = 'existing-project'",
            [],
            |row| row.get(0),
        )
        .expect("count existing project");
    assert_eq!(project_count, 1);
}

#[test]
fn focus_slot_rejects_project_from_the_wrong_lane() {
    let connection = migrated_database();
    insert_project(&connection, "project-b", "B");

    let error = connection
        .execute(
            "UPDATE focus_slots SET project_id = 'project-b' WHERE lane = 'A'",
            [],
        )
        .expect_err("lane mismatch must fail");

    assert_eq!(
        error.sqlite_error_code(),
        Some(ErrorCode::ConstraintViolation)
    );
}

#[test]
fn focus_slot_is_cleared_when_project_is_archived() {
    let connection = migrated_database();
    insert_project(&connection, "project-a", "A");
    connection
        .execute(
            "UPDATE focus_slots SET project_id = 'project-a' WHERE lane = 'A'",
            [],
        )
        .expect("set focus");

    connection
        .execute(
            "UPDATE projects SET archived = 1 WHERE id = 'project-a'",
            [],
        )
        .expect("archive project");

    let focus: Option<String> = connection
        .query_row(
            "SELECT project_id FROM focus_slots WHERE lane = 'A'",
            [],
            |row| row.get(0),
        )
        .expect("read focus");
    assert_eq!(focus, None);
}

#[test]
fn deleting_a_project_clears_focus_without_touching_unrelated_records() {
    let connection = migrated_database();
    insert_project(&connection, "project-a", "A");
    insert_project(&connection, "project-b", "B");
    connection
        .execute(
            "UPDATE focus_slots SET project_id = 'project-a' WHERE lane = 'A'",
            [],
        )
        .expect("set focus");

    connection
        .execute("DELETE FROM projects WHERE id = 'project-a'", [])
        .expect("delete focused project");

    let focus: Option<String> = connection
        .query_row(
            "SELECT project_id FROM focus_slots WHERE lane = 'A'",
            [],
            |row| row.get(0),
        )
        .expect("read focus");
    let remaining: i64 = connection
        .query_row(
            "SELECT COUNT(*) FROM projects WHERE id = 'project-b'",
            [],
            |row| row.get(0),
        )
        .expect("count unrelated project");

    assert_eq!(focus, None);
    assert_eq!(remaining, 1);
}

#[test]
fn weekly_priority_rejects_an_archived_project() {
    let connection = migrated_database();
    insert_project(&connection, "archived-project", "A");
    connection
        .execute(
            "UPDATE projects SET archived = 1 WHERE id = 'archived-project'",
            [],
        )
        .expect("archive project");

    let error = connection
        .execute(
            "INSERT INTO weekly_priorities (
                id, week_start, position, title, project_id, created_at, updated_at
             ) VALUES (
                'priority-archived', '2026-07-20', 1, 'Invalid',
                'archived-project', datetime('now'), datetime('now')
             )",
            [],
        )
        .expect_err("archived project must fail");

    assert_eq!(
        error.sqlite_error_code(),
        Some(ErrorCode::ConstraintViolation)
    );
}

#[test]
fn plan_period_rejects_an_end_before_the_start() {
    let connection = migrated_database();
    let error = connection
        .execute(
            "INSERT INTO plan_items (
                id, title, category, start_year, start_semester,
                end_year, end_semester, status, created_at, updated_at
             ) VALUES (
                'invalid-plan', 'Invalid', 'Cursos', 2027, 2,
                2027, 1, 'Planejado', datetime('now'), datetime('now')
             )",
            [],
        )
        .expect_err("invalid period must fail");

    assert_eq!(
        error.sqlite_error_code(),
        Some(ErrorCode::ConstraintViolation)
    );
}

#[test]
fn weekly_priority_position_is_unique_inside_a_week() {
    let connection = migrated_database();
    connection
        .execute(
            "INSERT INTO weekly_priorities (
                id, week_start, position, title, created_at, updated_at
             ) VALUES ('priority-1', '2026-07-13', 1, 'First', datetime('now'), datetime('now'))",
            [],
        )
        .expect("insert first priority");

    let error = connection
        .execute(
            "INSERT INTO weekly_priorities (
                id, week_start, position, title, created_at, updated_at
             ) VALUES ('priority-2', '2026-07-13', 1, 'Duplicate', datetime('now'), datetime('now'))",
            [],
        )
        .expect_err("duplicate position must fail");

    assert_eq!(
        error.sqlite_error_code(),
        Some(ErrorCode::ConstraintViolation)
    );
}

#[test]
fn archiving_a_course_keeps_its_credential() {
    let connection = migrated_database();
    connection
        .execute(
            "INSERT INTO courses (
                id, title, status, archived, created_at, updated_at
             ) VALUES ('course-1', 'Course', 'Concluído', 0, datetime('now'), datetime('now'))",
            [],
        )
        .expect("insert course");
    connection
        .execute(
            "INSERT INTO credentials (
                id, course_id, kind, title, stored_path, original_name,
                mime_type, created_at, updated_at
             ) VALUES (
                'credential-1', 'course-1', 'certificate', 'Certificate',
                'internal/demo.pdf', 'demo.pdf', 'application/pdf',
                datetime('now'), datetime('now')
             )",
            [],
        )
        .expect("insert credential");

    connection
        .execute("UPDATE courses SET archived = 1 WHERE id = 'course-1'", [])
        .expect("archive course");

    let credential_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM credentials", [], |row| row.get(0))
        .expect("count credentials");
    assert_eq!(credential_count, 1);
}

#[test]
fn books_enforce_progress_pages_rating_and_status_rules() {
    let connection = migrated_database();

    for invalid_statement in [
        "INSERT INTO books (
            id, title, status, progress_percent, created_at, updated_at
         ) VALUES ('invalid-progress', 'Book', 'Lendo', 101, datetime('now'), datetime('now'))",
        "INSERT INTO books (
            id, title, status, progress_percent, current_page, total_pages,
            created_at, updated_at
         ) VALUES (
            'invalid-pages', 'Book', 'Lendo', 50, 201, 200,
            datetime('now'), datetime('now')
         )",
        "INSERT INTO books (
            id, title, status, progress_percent, rating, created_at, updated_at
         ) VALUES (
            'invalid-rating', 'Book', 'Concluído', 100, 6,
            datetime('now'), datetime('now')
         )",
        "INSERT INTO books (
            id, title, status, progress_percent, created_at, updated_at
         ) VALUES (
            'invalid-status', 'Book', 'Unknown', 0,
            datetime('now'), datetime('now')
         )",
    ] {
        let error = connection
            .execute(invalid_statement, [])
            .expect_err("invalid book must fail");
        assert_eq!(
            error.sqlite_error_code(),
            Some(ErrorCode::ConstraintViolation)
        );
    }
}

#[test]
fn deleting_a_book_only_removes_its_database_record() {
    let connection = migrated_database();
    connection
        .execute(
            "INSERT INTO books (
                id, title, status, progress_percent, file_path, created_at, updated_at
             ) VALUES (
                'book-1', 'Book', 'Lendo', 25, 'C:\\Books\\book.pdf',
                datetime('now'), datetime('now')
             )",
            [],
        )
        .expect("insert book");

    connection
        .execute("DELETE FROM books WHERE id = 'book-1'", [])
        .expect("delete book");

    let book_count: i64 = connection
        .query_row("SELECT COUNT(*) FROM books", [], |row| row.get(0))
        .expect("count books");
    assert_eq!(book_count, 0);
}

#[test]
fn journal_enforces_one_valid_entry_per_day() {
    let connection = migrated_database();
    connection
        .execute(
            "INSERT INTO journal_entries (
                id, entry_date, summary, content_md, created_at, updated_at
             ) VALUES (
                'journal-1', '2026-11-18', 'Interview', '## Notes',
                datetime('now'), datetime('now')
             )",
            [],
        )
        .expect("insert journal entry");

    let duplicate = connection
        .execute(
            "INSERT INTO journal_entries (
                id, entry_date, summary, content_md, created_at, updated_at
             ) VALUES (
                'journal-2', '2026-11-18', 'Duplicate', '',
                datetime('now'), datetime('now')
             )",
            [],
        )
        .expect_err("duplicate day must fail");
    assert_eq!(
        duplicate.sqlite_error_code(),
        Some(ErrorCode::ConstraintViolation)
    );

    let invalid_date = connection
        .execute(
            "INSERT INTO journal_entries (
                id, entry_date, summary, content_md, created_at, updated_at
             ) VALUES (
                'journal-3', '2026-02-31', 'Invalid date', '',
                datetime('now'), datetime('now')
             )",
            [],
        )
        .expect_err("invalid calendar date must fail");
    assert_eq!(
        invalid_date.sqlite_error_code(),
        Some(ErrorCode::ConstraintViolation)
    );
}

#[test]
fn sqlite_accepts_a_bound_vacuum_destination() {
    let connection = migrated_database();
    let destination = std::env::temp_dir().join(format!(
        "focus-cockpit-vacuum-{}.sqlite3",
        std::process::id()
    ));
    let _ = std::fs::remove_file(&destination);

    connection
        .execute("VACUUM INTO ?1", params![destination.to_string_lossy()])
        .expect("create consistent snapshot");

    let snapshot = Connection::open(&destination).expect("open snapshot");
    let table_count: i64 = snapshot
        .query_row(
            "SELECT COUNT(*) FROM sqlite_master WHERE type = 'table'",
            [],
            |row| row.get(0),
        )
        .expect("count snapshot tables");
    assert!(table_count >= 9);
    drop(snapshot);
    let _ = std::fs::remove_file(destination);
}
