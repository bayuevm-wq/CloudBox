import os
from pydantic_settings import BaseSettings

class Settings(BaseSettings):
    APP_NAME: str = "Mini-Dropbox Metadata Server"
    API_V1_STR: str = "/api/v1"
    SECRET_KEY: str = os.getenv("SECRET_KEY", "super-secret-coordinator-key-change-in-production")
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days
    
    # Database
    # Default to sqlite locally, can be overridden by docker-compose with postgres
    DATABASE_URL: str = os.getenv("DATABASE_URL", "sqlite:///./metadata.db")
    
    # Internal JWT key shared with Storage Nodes to sign upload/download tickets
    SHARED_NODE_SECRET: str = os.getenv("SHARED_NODE_SECRET", "shared-secret-between-meta-and-storage")
    
    class Config:
        case_sensitive = True

settings = Settings()
