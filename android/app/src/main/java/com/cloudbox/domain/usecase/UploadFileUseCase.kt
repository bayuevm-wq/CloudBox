package com.cloudbox.domain.usecase

import com.cloudbox.domain.repository.FileRepository
import java.io.File
import javax.inject.Inject

class UploadFileUseCase @Inject constructor(
    private val repository: FileRepository
) {
    suspend operator fun invoke(localFile: File, relativePath: String): Result<Unit> {
        return repository.uploadFile(localFile, relativePath)
    }
}
