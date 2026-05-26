package com.cloudbox.data.database

import androidx.room.Database
import androidx.room.RoomDatabase

@Database(
    entities = [CachedFile::class, LocalSyncQueueItem::class, CachedUser::class],
    version = 1,
    exportSchema = false
)
abstract class CloudBoxDatabase : RoomDatabase() {
    abstract fun fileDao(): FileDao
    abstract fun syncDao(): SyncDao
}
