const { createAudioPlayer, createAudioResource, AudioPlayerStatus, VoiceConnectionStatus, StreamType } = require('@discordjs/voice');
const ytdlExec = require('youtube-dl-exec');
// บน server ใช้ system yt-dlp (pip install yt-dlp), local ใช้ bundled binary
const youtubedl = process.env.YOUTUBE_DL_SKIP_DOWNLOAD ? ytdlExec.create('yt-dlp') : ytdlExec;
const { getQueue, deleteQueue } = require('./queue');

function createPlayer() {
  return createAudioPlayer();
}

async function playSong(queue, song) {
  try {
    console.log('[player] Streaming URL:', song.url);
    const format = song.isLive
      ? 'bestaudio/best'  // live stream ไม่ filter codec
      : 'bestaudio[ext=webm]/bestaudio/best';

    const subprocess = youtubedl.exec(song.url, {
      format,
      output: '-',
      quiet: true,
      noWarnings: true,
      ...(song.isLive && { noPlaylistReverse: true }),
    }, { stdio: ['ignore', 'pipe', 'ignore'] });

    subprocess.on?.('error', (err) => console.error('[player] subprocess error:', err.message));
    subprocess.catch?.((err) => console.error('[player] subprocess exit:', err.exitCode ?? err.message));

    const resource = createAudioResource(subprocess.stdout, {
      inputType: StreamType.Arbitrary,
    });

    queue.player.play(resource);
    queue.connection.subscribe(queue.player);
  } catch (err) {
    console.error('[player] Error streaming song:', err.message);
    // ข้ามเพลงนี้ แล้วเล่นต่อ
    skipSong(queue);
  }
}

function skipSong(queue) {
  if (queue.loop && queue.songs.length > 0) {
    // ถ้า loop mode ให้เอาเพลงปัจจุบันใส่กลับท้าย queue
    queue.songs.push(queue.songs[0]);
  }
  queue.songs.shift();

  if (queue.songs.length > 0) {
    playSong(queue, queue.songs[0]);
  } else {
    cleanup(queue);
  }
}

function cleanup(queue) {
  setTimeout(() => {
    const q = getQueue(queue.guildId);
    if (q && q.songs.length === 0) {
      q.connection.destroy();
      deleteQueue(queue.guildId);
    }
  }, 60_000); // รอ 1 นาทีก่อน leave อัตโนมัติ
}

function setupPlayerEvents(queue, textChannel) {
  queue.player.on(AudioPlayerStatus.Idle, () => {
    skipSong(queue);
  });

  queue.player.on('error', (err) => {
    console.error('[player] Player error:', err.message);
    textChannel?.send(`เกิด error ขณะเล่นเพลง: ${err.message}`).catch(() => {});
    skipSong(queue);
  });

  queue.connection.on(VoiceConnectionStatus.Disconnected, async () => {
    try {
      const { entersState } = require('@discordjs/voice');
      await Promise.race([
        entersState(queue.connection, VoiceConnectionStatus.Signalling, 5_000),
        entersState(queue.connection, VoiceConnectionStatus.Connecting, 5_000),
      ]);
    } catch {
      deleteQueue(queue.guildId);
      queue.connection.destroy();
    }
  });
}

module.exports = { createPlayer, playSong, skipSong, cleanup, setupPlayerEvents };
