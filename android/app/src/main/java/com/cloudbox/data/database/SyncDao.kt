package com.cloudbox.data.database

import androidx.room.*
import kotlinx.coroutines.flow.Flow

@Dao
interface SyncDao {
    @Query("SELECT * FROM local_sync_queue ORDER BY timestamp ASC")
    fun getSyncQueue(): Flow<List<LocalSyncQueueItem>>

    @Query("SELECT * FROM local_sync_queue WHERE status = 'PENDING' ORDER BY timestamp ASC")
    suspend fun getPendingSyncItems(): List<LocalSyncQueueItem>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun enqueueItem(item: LocalSyncQueueItem): Long

    @Update
    suspend fun updateItem(item: LocalSyncQueueItem)

    @Delete
    suspend fun dequeueItem(item: LocalSyncQueueItem)

    @Query("DELETE FROM local_sync_queue WHERE status = 'COMPLETED'")
    suspend fun clearCompletedItems()

    @Query("DELETE FROM local_sync_queue")
    suspend fun clearQueue()
}
