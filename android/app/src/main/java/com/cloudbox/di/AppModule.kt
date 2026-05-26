package com.cloudbox.di

import android.content.Context
import android.content.SharedPreferences
import androidx.room.Room
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKeys
import com.cloudbox.data.api.CloudBoxApi
import com.cloudbox.data.database.CloudBoxDatabase
import com.cloudbox.data.database.FileDao
import com.cloudbox.data.database.SyncDao
import dagger.Module
import dagger.Provides
import dagger.hilt.InstallIn
import dagger.hilt.android.qualifiers.ApplicationContext
import dagger.hilt.components.SingletonComponent
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit
import javax.inject.Singleton

@Module
@InstallIn(SingletonComponent::class)
object AppModule {

    private const val BASE_URL = "http://10.0.2.2:8000/api/v1/" // 10.0.2.2 points to localhost from Android Emulator

    @Provides
    @Singleton
    fun provideSharedPreferences(@ApplicationContext context: Context): SharedPreferences {
        return try {
            val masterKeyAlias = MasterKeys.getOrCreate(MasterKeys.AES256_GCM_SPEC)
            EncryptedSharedPreferences.create(
                "cloudbox_secure_prefs",
                masterKeyAlias,
                context,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
        } catch (e: Exception) {
            // Fallback for emulator environments where keystore behaves unexpectedly
            context.getSharedPreferences("cloudbox_fallback_prefs", Context.MODE_PRIVATE)
        }
    }

    @Provides
    @Singleton
    fun provideDatabase(@ApplicationContext context: Context): CloudBoxDatabase {
        return Room.databaseBuilder(
            context,
            CloudBoxDatabase::class.java,
            "cloudbox.db"
        ).fallbackToDestructiveMigration().build()
    }

    @Provides
    fun provideFileDao(db: CloudBoxDatabase): FileDao = db.fileDao()

    @Provides
    fun provideSyncDao(db: CloudBoxDatabase): SyncDao = db.syncDao()

    @Provides
    @Singleton
    fun provideAuthInterceptor(sharedPrefs: SharedPreferences): Interceptor {
        return Interceptor { chain ->
            val requestBuilder = chain.request().newBuilder()
            val token = sharedPrefs.getString("jwt_token", null)
            if (token != null) {
                requestBuilder.addHeader("Authorization", "Bearer $token")
            }
            chain.proceed(requestBuilder.build())
        }
    }

    @Provides
    @Singleton
    fun provideOkHttpClient(authInterceptor: Interceptor): OkHttpClient {
        val logging = HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BODY
        }
        return OkHttpClient.Builder()
            .addInterceptor(authInterceptor)
            .addInterceptor(logging)
            .connectTimeout(30, TimeUnit.SECONDS)
            .readTimeout(30, TimeUnit.SECONDS)
            .writeTimeout(30, TimeUnit.SECONDS)
            .build()
    }

    @Provides
    @Singleton
    fun provideCloudBoxApi(okHttpClient: OkHttpClient): CloudBoxApi {
        return Retrofit.Builder()
            .baseUrl(BASE_URL)
            .client(okHttpClient)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(CloudBoxApi::class.java)
    }
}
