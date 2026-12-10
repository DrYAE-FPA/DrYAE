package com.dryae.android.downloads

import android.app.DownloadManager
import android.content.Context
import android.os.Bundle
import android.view.LayoutInflater
import android.view.ViewGroup
import androidx.appcompat.app.AppCompatActivity
import androidx.recyclerview.widget.LinearLayoutManager
import androidx.recyclerview.widget.RecyclerView
import com.dryae.android.R
import com.dryae.android.databinding.ActivityDownloadsBinding
import com.dryae.android.databinding.ItemDownloadBinding

/** Liste des téléchargements (lus depuis le DownloadManager d'Android). */
class DownloadsActivity : AppCompatActivity() {

    private lateinit var b: ActivityDownloadsBinding
    private val adapter = DownloadsAdapter()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        b = ActivityDownloadsBinding.inflate(layoutInflater)
        setContentView(b.root)
        setSupportActionBar(b.toolbar)
        supportActionBar?.setDisplayHomeAsUpEnabled(true)
        b.toolbar.setNavigationOnClickListener { finish() }

        b.list.layoutManager = LinearLayoutManager(this)
        b.list.adapter = adapter
    }

    override fun onResume() {
        super.onResume()
        refresh()
    }

    private fun refresh() {
        val dm = getSystemService(Context.DOWNLOAD_SERVICE) as DownloadManager
        val items = ArrayList<DownloadItem>()
        dm.query(DownloadManager.Query()).use { c ->
            val iTitle = c.getColumnIndex(DownloadManager.COLUMN_TITLE)
            val iStatus = c.getColumnIndex(DownloadManager.COLUMN_STATUS)
            val iTotal = c.getColumnIndex(DownloadManager.COLUMN_TOTAL_SIZE_BYTES)
            val iSoFar = c.getColumnIndex(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)
            while (c.moveToNext()) {
                items.add(
                    DownloadItem(
                        title = c.getString(iTitle) ?: "",
                        status = c.getInt(iStatus),
                        total = c.getLong(iTotal),
                        soFar = c.getLong(iSoFar),
                    )
                )
            }
        }
        b.empty.visibility = if (items.isEmpty()) android.view.View.VISIBLE else android.view.View.GONE
        adapter.submit(items)
    }

    data class DownloadItem(val title: String, val status: Int, val total: Long, val soFar: Long)

    inner class DownloadsAdapter : RecyclerView.Adapter<DownloadsAdapter.VH>() {
        private val data = ArrayList<DownloadItem>()

        fun submit(list: List<DownloadItem>) {
            data.clear(); data.addAll(list); notifyDataSetChanged()
        }

        inner class VH(val v: ItemDownloadBinding) : RecyclerView.ViewHolder(v.root)

        override fun onCreateViewHolder(parent: ViewGroup, viewType: Int): VH =
            VH(ItemDownloadBinding.inflate(LayoutInflater.from(parent.context), parent, false))

        override fun getItemCount() = data.size

        override fun onBindViewHolder(h: VH, position: Int) {
            val it = data[position]
            h.v.name.text = it.title
            val pct = if (it.total > 0) (it.soFar * 100 / it.total).toInt() else 0
            h.v.bar.progress = pct
            h.v.bar.visibility = if (it.status == DownloadManager.STATUS_RUNNING ||
                it.status == DownloadManager.STATUS_PENDING
            ) android.view.View.VISIBLE else android.view.View.GONE
            h.v.status.text = when (it.status) {
                DownloadManager.STATUS_SUCCESSFUL -> getString(R.string.dl_done)
                DownloadManager.STATUS_RUNNING -> getString(R.string.dl_running, pct)
                DownloadManager.STATUS_PAUSED -> getString(R.string.dl_paused)
                DownloadManager.STATUS_PENDING -> getString(R.string.dl_pending)
                DownloadManager.STATUS_FAILED -> getString(R.string.dl_failed)
                else -> ""
            }
        }
    }
}
