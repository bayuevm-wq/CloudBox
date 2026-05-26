package com.cloudbox.data.database

import androidx.room.Entity
import androidx.room.PrimaryKey
import java.util.UUID

@Entity(tableName = "cached_files")
data class CachedFile(
    @PrimaryKey val id: String,
    val path: String,
    val size: Long,
    val fileHash: String,
    val versionNumber: Int,
    val isDeleted: Boolean,
    val createdAt: String,
    val updatedAt: String,
    // Helper fields for local storage management
    val isLocalCopyAvailable: Boolean = false,
    val localFilePath: String? = null,
    val isStarred: Boolean = false
)

@Entity(tableName = "local_sync_queue")
data class LocalSyncQueueItem(
    @PrimaryKey(autoGenerate = true) val queueId: Long = 0,
    val actionType: String, // "UPLOAD" | "DELETE" | "RENAME"
    val filePath: String,   // Local absolute path for uploads
    val relativePath: String, // Relative path on Dropbox
    val targetNewPath: String? = null, // Used for renames
    val fileSize: Long = 0,
    val status: String = "PENDING", // "PENDING" | "PROCESSING" | "FAILED"
    val timestamp: Long = System.currentTimeMillis(),
    val errorDetails: String? = null
)

@Entity(tableName = "user_sessions")
data class CachedUser(
    @PrimaryKey val id: String,
    val username: String,
    val email: String,
    val token: String,
    val isActive: Boolean = true
)
