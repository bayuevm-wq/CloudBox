package com.cloudbox.domain.model

data class User(
    val id: String,
    val username: String,
    val email: String,
    val token: String
)

data class FileVersion(
    val id: String,
    val versionNumber: Int,
    val size: Long,
    val fileHash: String,
    val createdAt: String
)

data class FileItem(
    val id: String,
    val path: String,
    val size: Long,
    val fileHash: String,
    val versionNumber: Int,
    val isDeleted: Boolean,
    val createdAt: String,
    val updatedAt: String,
    // Calculated representation
    val name: String,
    val type: FileType,
    val versions: List<FileVersion> = emptyList(),
    // Mobile caching flags
    val isLocalCopyAvailable: Boolean = false,
    val localFilePath: String? = null,
    val isStarred: Boolean = false
)

enum class FileType {
    FILE, FOLDER
}

data class StorageStats(
    val totalUsers: Int,
    val totalFiles: Int,
    val activeFiles: Int,
    val deletedFiles: Int,
    val totalChunks: Int,
    val deduplicatedChunks: Int,
    val totalPhysicalStorageBytes: Long,
    val activeNodes: Int,
    val usedSpaceBytes: Long,
    val totalCapacityBytes: Long
)
