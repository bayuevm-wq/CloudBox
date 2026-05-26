package com.cloudbox.workers

import android.content.Context
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.cloudbox.domain.repository.FileRepository
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.components.SingletonComponent

class BackupWorker(
    context: Context,
    params: WorkerParameters
) : CoroutineWorker(context, params) {

    @EntryPoint
    @InstallIn(SingletonComponent::class)
    interface BackupWorkerEntryPoint {
        fun fileRepository(): FileRepository
    }

    override suspend fun doWork(): Result {
        val entryPoint = EntryPointAccessors.fromApplication(
            applicationContext,
            BackupWorkerEntryPoint::class.java
        )
        val repository = entryPoint.fileRepository()

        // 1. Process offline sync queue
        val syncResult = repository.processOfflineQueue()
        if (syncResult.isFailure) {
            return Result.retry()
        }

        // 2. Perform mock camera upload backup (if backup directory configured)
        // Here we simulate checking new media items and calling uploadFile
        return Result.success()
    }
}
