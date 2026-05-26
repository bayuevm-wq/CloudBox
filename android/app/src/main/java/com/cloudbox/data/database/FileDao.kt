package com.cloudbox.data.database

import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Dao
interface FileDao {
    @Query("SELECT * FROM cached_files WHERE isDeleted = 0 ORDER BY path ASC")
    fun getAllActiveFiles(): Flow<List<CachedFile>>

    @Query("SELECT * FROM cached_files WHERE id = :id")
    suspend fun getFileById(id: String): CachedFile?

    @Query("SELECT * FROM cached_files WHERE path = :path")
    suspend fun getFileByPath(path: String): CachedFile?

    @Query("SELECT * FROM cached_files WHERE isStarred = 1 AND isDeleted = 0")
    fun getStarredFiles(): Flow<List<CachedFile>>

    @Query("SELECT * FROM cached_files WHERE localFilePath IS NOT NULL AND isDeleted = 0")
    fun getOfflineAvailableFiles(): Flow<List<CachedFile>>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertFiles(files: List<CachedFile>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun insertFile(file: CachedFile)

    @Update
    suspend fun updateFile(file: CachedFile)

    @Delete
    suspend fun deleteFile(file: CachedFile)

    @Query("DELETE FROM cached_files")
    suspend fun clearAllFiles()
}
