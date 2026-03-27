const { joinVoiceChannel, VoiceConnectionStatus } = require('@discordjs/voice');

async function connectToChannel(voiceChannel) {
  const connection = joinVoiceChannel({
    channelId: voiceChannel.id,
    guildId: voiceChannel.guild.id,
    adapterCreator: voiceChannel.guild.voiceAdapterCreator,
    selfDeaf: true,
  });

  connection.on('stateChange', (oldState, newState) => {
    console.log(`[connection] state: ${oldState.status} → ${newState.status}`);
    if (newState.status === VoiceConnectionStatus.Connecting && newState.networking) {
      newState.networking.on('debug', (msg) => console.log('[voice-net]', msg));
    }
  });

  connection.on('error', (err) => {
    console.error('[connection] error event:', err.message);
  });

  // return ทันทีโดยไม่รอ Ready
  return connection;
}

module.exports = { connectToChannel };
