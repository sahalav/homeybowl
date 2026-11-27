import argparse
import getpass
import secrets
import sys
import warnings
from pathlib import Path
from urllib.parse import unquote, urlparse

import psycopg
from django.core.management.utils import get_random_secret_key
from dotenv import dotenv_values
from psycopg import sql


BACKEND_DIR = Path(__file__).resolve().parent
ENV_PATH = BACKEND_DIR / ".env"
APP_ROLE = "homeybowl_dev"
APP_DATABASE = "homeybowl_dev"
PENDING_MARKER = "LOCAL_SETUP_PENDING=1"


def prompt(label, default):
    value = input(f"{label} [{default}]: ").strip()
    return value or default


def prompt_hidden(label):
    with warnings.catch_warnings():
        warnings.simplefilter("error", getpass.GetPassWarning)
        try:
            return getpass.getpass(label)
        except (getpass.GetPassWarning, OSError) as exc:
            raise RuntimeError(
                "A hidden password prompt is unavailable. Run this script "
                "from a local interactive terminal."
            ) from exc


def connect_admin(host, port, username, password, database):
    return psycopg.connect(
        host=host,
        port=port,
        user=username,
        password=password,
        dbname=database,
        connect_timeout=5,
        autocommit=True,
    )


def require_creation_privileges(connection):
    with connection.cursor() as cursor:
        cursor.execute(
            """
            SELECT rolsuper, rolcreatedb, rolcreaterole
            FROM pg_roles
            WHERE rolname = current_user
            """
        )
        privileges = cursor.fetchone()

    if not privileges or not (
        privileges[0] or (privileges[1] and privileges[2])
    ):
        raise RuntimeError(
            "The connected PostgreSQL account needs CREATEROLE and CREATEDB "
            "permissions (or superuser privileges)."
        )


def resource_exists(connection):
    with connection.cursor() as cursor:
        cursor.execute("SELECT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = %s)", (APP_ROLE,))
        role_exists = cursor.fetchone()[0]
        cursor.execute(
            "SELECT EXISTS (SELECT 1 FROM pg_database WHERE datname = %s)",
            (APP_DATABASE,),
        )
        database_exists = cursor.fetchone()[0]
    return role_exists, database_exists


def create_role(connection, password):
    statement = sql.SQL("CREATE ROLE {} LOGIN PASSWORD {}").format(
        sql.Identifier(APP_ROLE),
        sql.Literal(password),
    )
    with connection.cursor() as cursor:
        cursor.execute(statement)


def create_database(connection):
    statement = sql.SQL("CREATE DATABASE {} OWNER {}").format(
        sql.Identifier(APP_DATABASE),
        sql.Identifier(APP_ROLE),
    )
    with connection.cursor() as cursor:
        cursor.execute(statement)


def verify_app_connection(host, port, password, database):
    with psycopg.connect(
        host=host,
        port=port,
        user=APP_ROLE,
        password=password,
        dbname=database,
        connect_timeout=5,
    ) as connection:
        with connection.cursor() as cursor:
            cursor.execute("SELECT current_user, current_database()")
            return cursor.fetchone()


def write_env(host, port, password, pending):
    database_url = (
        f"postgresql://{APP_ROLE}:{password}@{host}:{port}/{APP_DATABASE}"
    )
    lines = [
        f"SECRET_KEY={get_random_secret_key()}",
        f"JWT_SIGNING_KEY={get_random_secret_key()}",
        "DEBUG=True",
        "ALLOWED_HOSTS=localhost,127.0.0.1",
        f"DATABASE_URL={database_url}",
        "CORS_ALLOWED_ORIGINS=http://localhost:5173,http://127.0.0.1:5173,http://localhost:5175,http://127.0.0.1:5175,http://localhost:5176",
    ]
    if pending:
        lines.append(PENDING_MARKER)

    content = "\n".join(lines) + "\n"
    if pending:
        with ENV_PATH.open("x", encoding="utf-8", newline="\n") as env_file:
            env_file.write(content)
    else:
        ENV_PATH.write_text(content, encoding="utf-8", newline="\n")


def load_pending_env():
    if not ENV_PATH.is_file():
        raise RuntimeError("No interrupted setup was found; backend/.env is missing.")

    values = dotenv_values(ENV_PATH)
    if values.get("LOCAL_SETUP_PENDING") != "1":
        raise RuntimeError(
            "backend/.env is not marked as an interrupted setup; refusing to "
            "modify it."
        )

    parsed_url = urlparse(values.get("DATABASE_URL", ""))
    if (
        parsed_url.scheme != "postgresql"
        or parsed_url.username != APP_ROLE
        or parsed_url.path.lstrip("/") != APP_DATABASE
        or not parsed_url.password
    ):
        raise RuntimeError(
            "The pending environment file does not match the expected local "
            "database setup."
        )

    return (
        parsed_url.hostname or "127.0.0.1",
        parsed_url.port or 5432,
        unquote(parsed_url.password),
    )


def finish_pending_env():
    lines = [
        line
        for line in ENV_PATH.read_text(encoding="utf-8").splitlines()
        if line != PENDING_MARKER
    ]
    ENV_PATH.write_text("\n".join(lines) + "\n", encoding="utf-8", newline="\n")


def report_database_error(exc):
    if ENV_PATH.exists() and PENDING_MARKER in ENV_PATH.read_text(
        encoding="utf-8"
    ):
        print(
            "The generated credentials remain in the ignored backend/.env. "
            "After resolving the PostgreSQL issue, rerun this script with "
            "--resume."
        )


def run_initial_setup():
    if ENV_PATH.exists():
        raise RuntimeError(
            "backend/.env already exists. It will not be overwritten. Use "
            "--resume only if this script previously reported an interrupted "
            "setup."
        )

    host = prompt("PostgreSQL host", "127.0.0.1")
    port = int(prompt("PostgreSQL port", "5432"))
    admin_user = prompt("PostgreSQL administrator role", "postgres")
    maintenance_database = prompt("Maintenance database", "postgres")
    admin_password = prompt_hidden("PostgreSQL administrator password (hidden): ")

    try:
        with connect_admin(
            host,
            port,
            admin_user,
            admin_password,
            maintenance_database,
        ) as admin_connection:
            require_creation_privileges(admin_connection)
            existing_role, existing_database = resource_exists(admin_connection)
            if existing_role or existing_database:
                resources = []
                if existing_role:
                    resources.append("role")
                if existing_database:
                    resources.append("database")
                raise RuntimeError(
                    f"The target {', '.join(resources)} already exists. No "
                    "existing PostgreSQL objects were changed; inspect them "
                    "before choosing another setup."
                )

            app_password = secrets.token_urlsafe(32)
            write_env(host, port, app_password, pending=True)
            create_role(admin_connection, app_password)
            create_database(admin_connection)

        verify_app_connection(host, port, app_password, APP_DATABASE)
        finish_pending_env()
    except psycopg.Error:
        raise

    print("Application role and database created.")
    print("PostgreSQL application connection verified.")
    print("Django and JWT secrets were generated in backend/.env.")
    print("Secret values were not displayed.")


def run_resume():
    host, port, app_password = load_pending_env()
    admin_user = prompt("PostgreSQL administrator role", "postgres")
    maintenance_database = prompt("Maintenance database", "postgres")
    admin_password = prompt_hidden("PostgreSQL administrator password (hidden): ")

    try:
        with connect_admin(
            host,
            port,
            admin_user,
            admin_password,
            maintenance_database,
        ) as admin_connection:
            require_creation_privileges(admin_connection)
            role_exists, database_exists = resource_exists(admin_connection)

            if role_exists:
                try:
                    verify_app_connection(host, port, app_password, maintenance_database)
                except psycopg.Error as exc:
                    raise RuntimeError(
                        "The existing application role does not authenticate "
                        "with the pending local credentials. No role or "
                        "database was changed."
                    ) from exc
            else:
                create_role(admin_connection, app_password)

            if database_exists:
                with admin_connection.cursor() as cursor:
                    cursor.execute(
                        """
                        SELECT owner.rolname
                        FROM pg_database AS database
                        JOIN pg_roles AS owner ON owner.oid = database.datdba
                        WHERE database.datname = %s
                        """,
                        (APP_DATABASE,),
                    )
                    owner = cursor.fetchone()[0]
                if owner != APP_ROLE:
                    raise RuntimeError(
                        "The existing database is not owned by the application "
                        "role. It was not changed."
                    )
            else:
                create_database(admin_connection)

        verify_app_connection(host, port, app_password, APP_DATABASE)
        finish_pending_env()
    except psycopg.Error:
        raise

    print("Pending PostgreSQL setup completed and connection verified.")
    print("Secret values were not displayed.")


def main():
    parser = argparse.ArgumentParser(
        description=(
            "Create the Homey Bowl development database and generate a local "
            "backend/.env without displaying secrets."
        )
    )
    parser.add_argument(
        "--resume",
        action="store_true",
        help="Resume a setup previously interrupted after backend/.env was created.",
    )
    args = parser.parse_args()

    try:
        if args.resume:
            run_resume()
        else:
            run_initial_setup()
    except (RuntimeError, ValueError) as exc:
        print(f"Setup stopped: {exc}")
        return 1
    except psycopg.Error as exc:
        report_database_error(exc)
        print(
            f"Setup stopped ({type(exc).__name__}, SQLSTATE "
            f"{exc.sqlstate or 'unknown'})."
        )
        return 1

    return 0


if __name__ == "__main__":
    sys.exit(main())
