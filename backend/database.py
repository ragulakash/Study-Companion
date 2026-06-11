import logging
from sqlalchemy import create_engine
from sqlalchemy.orm import declarative_base, sessionmaker
from sqlalchemy.engine import URL
import backend.config as config

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger("database")

Base = declarative_base()
Engine = None
SessionLocal = None

def init_db():
    global Engine, SessionLocal
    db_url = config.DATABASE_URL
    
    # Try PostgreSQL first if configured
    if "postgresql" in db_url:
        try:
            logger.info("Attempting to connect to PostgreSQL...")
            
            # Check if database exists, create if not
            # To do this, we temporarily connect to the default 'postgres' database
            from sqlalchemy_utils import database_exists, create_database
            # Wait, sqlalchemy_utils might not be installed. Let's do it using raw psycopg2 connection if needed,
            # or try database_exists, and handle ImportError.
        except ImportError:
            pass
            
        # We can implement a clean raw connection attempt using psycopg2
        import psycopg2
        from psycopg2.extensions import ISOLATION_LEVEL_AUTOCOMMIT
        
        try:
            # Parse connection details
            # e.g., postgresql://postgres:postgres@localhost:5432/study_companion
            # Let's extract the db name and connection params to check/create the db
            from urllib.parse import urlparse
            result = urlparse(db_url)
            username = result.username or "postgres"
            password = result.password or "postgres"
            host = result.hostname or "localhost"
            port = result.port or 5432
            dbname = result.path.lstrip("/") or "study_companion"
            
            # Connect to 'postgres' default database to check if our DB exists
            conn = psycopg2.connect(
                dbname="postgres",
                user=username,
                password=password,
                host=host,
                port=port,
                connect_timeout=3
            )
            conn.set_isolation_level(ISOLATION_LEVEL_AUTOCOMMIT)
            cursor = conn.cursor()
            cursor.execute(f"SELECT 1 FROM pg_catalog.pg_database WHERE datname = '{dbname}'")
            exists = cursor.fetchone()
            if not exists:
                logger.info(f"Database '{dbname}' does not exist. Creating...")
                cursor.execute(f"CREATE DATABASE {dbname}")
                logger.info(f"Database '{dbname}' created successfully.")
            cursor.close()
            conn.close()
            
            # Now build engine with target database
            Engine = create_engine(db_url, pool_pre_ping=True)
            # Test connection
            with Engine.connect() as conn:
                pass
            logger.info("Successfully connected to PostgreSQL database.")
            
        except Exception as e:
            logger.warning(f"Failed to connect to PostgreSQL ({e}). Falling back to local SQLite...")
            sqlite_url = "sqlite:///./study_companion.db"
            Engine = create_engine(sqlite_url, connect_args={"check_same_thread": False})
            logger.info("Successfully initialized SQLite fallback database.")
    else:
        # Default directly to SQLite
        logger.info("Configured for SQLite database.")
        Engine = create_engine(db_url, connect_args={"check_same_thread": False})
        
    SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=Engine)

# Initialize Engine and Session
init_db()

def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
