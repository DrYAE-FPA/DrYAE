package com.dryae.android.downloads

import android.app.DownloadManager
import android.content.Context
import android.net.Uri
import android.os.Environment
import android.webkit.CookieManager
import android.webkit.MimeTypeMap
import android.webkit.URLUtil
import android.widget.Toast
import com.dryae.android.R

/**
 * Moteur de téléchargement — étape 1 : s'appuie sur le DownloadManager d'Android
 * (fiable, notification, reprise de base). Les étapes suivantes le remplaceront par
 * un moteur maison multi-connexions, puis les vidéos (yt-dlp) et les torrents.
 */
object DownloadHelper {

    fun enqueue(
        context: Context,
        url: String,
        userAgent: String? = null,
        contentDisposition: String? = null,
        mimeType: String? = null,
    ) {
        if (!url.startsWith("http://") && !url.startsWith("https://")) {
            Toast.makeText(context, R.string.cannot_download, Toast.LENGTH_SHORT).show()
            return
        }
        val fileName = URLUtil.guessFileName(url, contentDisposition, mimeType)
        val request = DownloadManager.Request(Uri.parse(url)).apply {
            setTitle(fileName)
            setDescription(context.getString(R.string.app_name))
            setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED)
            setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, fileName)
            setAllowedOverMetered(true)
            setAllowedOverRoaming(true)
            if (!userAgent.isNullOrEmpty()) addRequestHeader("User-Agent", userAgent)
            val cookie = runCatching { CookieManager.getInstance().getCookie(url) }.getOrNull()
            if (!cookie.isNullOrEmpty()) addRequestHeader("Cookie", cookie)
            val type = mimeType ?: guessMime(fileName)
            if (!type.isNullOrEmpty()) setMimeType(type)
        }
        val dm = context.getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        runCatching { dm.enqueue(request) }
            .onSuccess {
                Toast.makeText(
                    context,
                    context.getString(R.string.download_started, fileName),
                    Toast.LENGTH_SHORT
                ).show()
            }
            .onFailure {
                Toast.makeText(context, R.string.cannot_download, Toast.LENGTH_SHORT).show()
            }
    }

    private fun guessMime(name: String): String? {
        val ext = MimeTypeMap.getFileExtensionFromUrl(name) ?: return null
        return MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext.lowercase())
    }
}
