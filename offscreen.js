let mediaRecorder;
let mediaStream;
let chunks = [];
let recordingInterval;
let currentTabInfo = null;
let chunkNumber = 0;
let lastChunkAudio = null; // Store last 3 seconds of previous chunk
let isRecording = false;

function arrayBufferToBase64(buffer) {
    let binary = "";
    const bytes = new Uint8Array(buffer);
    const len = bytes.byteLength;
    for (let i = 0; i < len; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

// Audio processing utilities
class AudioProcessor {
    constructor() {
        this.audioContext = null;
        this.audioBuffer = [];
        this.sampleRate = 44100;
    }

    async initializeAudioContext() {
        if (!this.audioContext) {
            this.audioContext = new AudioContext();
        }
        if (this.audioContext.state === 'suspended') {
            await this.audioContext.resume();
        }
    }

    async processAudioForOverlap(audioBlob, overlapDuration) {
        try {
            await this.initializeAudioContext();
            const arrayBuffer = await audioBlob.arrayBuffer();
            const audioBuffer = await this.audioContext.decodeAudioData(arrayBuffer);

            // Extract last N seconds for overlap
            const overlapSamples = Math.floor((overlapDuration / 1000) * audioBuffer.sampleRate);
            const totalSamples = audioBuffer.length;

            if (totalSamples > overlapSamples) {
                const overlapStart = totalSamples - overlapSamples;
                const overlapBuffer = this.audioContext.createBuffer(
                    audioBuffer.numberOfChannels,
                    overlapSamples,
                    audioBuffer.sampleRate
                );

                // Copy the last N seconds
                for (let channel = 0; channel < audioBuffer.numberOfChannels; channel++) {
                    const sourceData = audioBuffer.getChannelData(channel);
                    const overlapData = overlapBuffer.getChannelData(channel);
                    for (let i = 0; i < overlapSamples; i++) {
                        overlapData[i] = sourceData[overlapStart + i];
                    }
                }
                return overlapBuffer;
            }
            return null;
        } catch (error) {
            console.error('Error processing audio for overlap:', error);
            return null;
        }
    }

    async createOverlappedChunk(previousOverlap, currentBlob) {
        try {
            if (!previousOverlap) {
                return currentBlob;
            }

            await this.initializeAudioContext();
            const currentArrayBuffer = await currentBlob.arrayBuffer();
            const currentAudioBuffer = await this.audioContext.decodeAudioData(currentArrayBuffer);

            // Create new buffer with overlap + current audio
            const overlapSamples = previousOverlap.length;
            const totalSamples = overlapSamples + currentAudioBuffer.length;
            const combinedBuffer = this.audioContext.createBuffer(
                currentAudioBuffer.numberOfChannels,
                totalSamples,
                currentAudioBuffer.sampleRate
            );

            // Copy overlap first, then current audio
            for (let channel = 0; channel < currentAudioBuffer.numberOfChannels; channel++) {
                const combinedData = combinedBuffer.getChannelData(channel);
                const overlapData = previousOverlap.getChannelData(channel);
                const currentData = currentAudioBuffer.getChannelData(channel);

                // Copy overlap
                for (let i = 0; i < overlapSamples; i++) {
                    combinedData[i] = overlapData[i];
                }

                // Copy current audio
                for (let i = 0; i < currentAudioBuffer.length; i++) {
                    combinedData[overlapSamples + i] = currentData[i];
                }
            }

            // Convert back to blob
            return await this.audioBufferToBlob(combinedBuffer);
        } catch (error) {
            console.error('Error creating overlapped chunk:', error);
            return currentBlob; // Fallback to original
        }
    }

    async audioBufferToBlob(audioBuffer) {
        const offlineContext = new OfflineAudioContext(
            audioBuffer.numberOfChannels,
            audioBuffer.length,
            audioBuffer.sampleRate
        );
        const source = offlineContext.createBufferSource();
        source.buffer = audioBuffer;
        source.connect(offlineContext.destination);
        source.start();
        const renderedBuffer = await offlineContext.startRendering();

        // Convert to WAV format
        const wav = this.audioBufferToWav(renderedBuffer);
        return new Blob([wav], { type: 'audio/wav' });
    }

    audioBufferToWav(buffer) {
        const length = buffer.length;
        const numberOfChannels = buffer.numberOfChannels;
        const sampleRate = buffer.sampleRate;
        const arrayBuffer = new ArrayBuffer(44 + length * numberOfChannels * 2);
        const view = new DataView(arrayBuffer);

        // WAV header
        const writeString = (offset, string) => {
            for (let i = 0; i < string.length; i++) {
                view.setUint8(offset + i, string.charCodeAt(i));
            }
        };

        writeString(0, 'RIFF');
        view.setUint32(4, 36 + length * numberOfChannels * 2, true);
        writeString(8, 'WAVE');
        writeString(12, 'fmt ');
        view.setUint32(16, 16, true);
        view.setUint16(20, 1, true);
        view.setUint16(22, numberOfChannels, true);
        view.setUint32(24, sampleRate, true);
        view.setUint32(28, sampleRate * numberOfChannels * 2, true);
        view.setUint16(32, numberOfChannels * 2, true);
        view.setUint16(34, 16, true);
        writeString(36, 'data');
        view.setUint32(40, length * numberOfChannels * 2, true);

        // Convert audio data
        let offset = 44;
        for (let i = 0; i < length; i++) {
            for (let channel = 0; channel < numberOfChannels; channel++) {
                const sample = Math.max(-1, Math.min(1, buffer.getChannelData(channel)[i]));
                view.setInt16(offset, sample < 0 ? sample * 0x8000 : sample * 0x7FFF, true);
                offset += 2;
            }
        }
        return arrayBuffer;
    }
}

const audioProcessor = new AudioProcessor();

chrome.runtime.onMessage.addListener(async (message, sender, sendResponse) => {
    if (message.target !== 'offscreen') return;

    console.log('Offscreen received message:', message.type);

    try {
        if (message.type === 'start-recording') {
            console.log('Starting enhanced recording in offscreen document');
            await startRecording(message.data);
        } else if (message.type === 'stop-recording') {
            console.log('Stopping recording in offscreen document');
            stopRecording();
        }
    } catch (error) {
        console.error('Error in offscreen document:', error);
        chrome.runtime.sendMessage({
            action: "status",
            text: "Offscreen error: " + error.message
        });
    }
});

async function startRecording(data) {
    try {
        currentTabInfo = data.tabInfo;
        chunkNumber = 0;
        lastChunkAudio = null;

        console.log(`Starting recording from tab: ${currentTabInfo.title}`);
        console.log('Stream ID:', data.streamId);

        updateStatus(`Initializing audio capture for: ${currentTabInfo.title}`);

        // Get the media stream using the stream ID
        const media = await navigator.mediaDevices.getUserMedia({
            audio: {
                mandatory: {
                    chromeMediaSource: "tab",
                    chromeMediaSourceId: data.streamId,
                },
            },
            video: false
        });

        mediaStream = media;
        console.log('Media stream obtained successfully');

        // Continue to play the captured audio to the user
        await audioProcessor.initializeAudioContext();
        const source = audioProcessor.audioContext.createMediaStreamSource(media);
        source.connect(audioProcessor.audioContext.destination);

        // Set up MediaRecorder
        const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/wav";
        console.log('Using mime type:', mimeType);

        mediaRecorder = new MediaRecorder(media, {
            mimeType,
            audioBitsPerSecond: 128000 // Good quality for transcription
        });

        mediaRecorder.ondataavailable = (event) => {
            console.log('Data available, size:', event.data.size);
            if (event.data.size > 0) {
                chunks.push(event.data);
            }
        };

        mediaRecorder.onstop = async () => {
            console.log('MediaRecorder stopped, processing chunk');
            if (chunks.length > 0) {
                await processAudioChunk();
            }
        };

        mediaRecorder.onerror = (event) => {
            console.error('MediaRecorder error:', event);
            chrome.runtime.sendMessage({
                action: "status",
                text: `Recording error: ${event.error}`
            });
        };

        // Start recording
        mediaRecorder.start();
        isRecording = true;
        console.log('MediaRecorder started');

        // Record in chunks with overlap consideration
        recordingInterval = setInterval(async () => {
            if (mediaRecorder && mediaRecorder.state === "recording") {
                console.log('Stopping for chunk processing');
                mediaRecorder.stop();

                // Small delay to ensure data is available
                setTimeout(() => {
                    if (mediaRecorder && isRecording) {
                        console.log('Restarting recording');
                        mediaRecorder.start();
                    }
                }, 100);
            }
        }, data.chunkDuration);

        updateStatus(`Recording from: ${currentTabInfo.title}`);

    } catch (error) {
        console.error('Error starting recording:', error);
        chrome.runtime.sendMessage({
            action: "status",
            text: "Failed to start recording: " + error.message
        });
        throw error;
    }
}

async function processAudioChunk() {
    try {
        chunkNumber++;
        console.log(`Processing chunk ${chunkNumber}`);

        const mimeType = MediaRecorder.isTypeSupported("audio/webm") ? "audio/webm" : "audio/wav";
        const currentBlob = new Blob(chunks, { type: mimeType });
        chunks = [];

        console.log(`Processing chunk ${chunkNumber} with overlap, size: ${currentBlob.size}`);

        // Create overlapped chunk if we have previous audio
        const finalBlob = await audioProcessor.createOverlappedChunk(lastChunkAudio, currentBlob);

        // Extract overlap for next chunk (last 3 seconds)
        lastChunkAudio = await audioProcessor.processAudioForOverlap(currentBlob, 3000);

        // Convert to base64 and send for transcription
        const arrayBuffer = await finalBlob.arrayBuffer();
        const base64Audio = arrayBufferToBase64(arrayBuffer);

        console.log(`Base64 audio length: ${base64Audio.length}`);

        const chunkInfo = {
            chunkNumber: chunkNumber,
            timestamp: new Date().toLocaleTimeString(),
            tabTitle: currentTabInfo.title,
            tabId: currentTabInfo.id,
            hasOverlap: chunkNumber > 1
        };

        console.log('Sending transcription request to background script');

        // Send to background script for API transcription
        chrome.runtime.sendMessage({
            action: "transcribeAudio",
            audioData: base64Audio,
            chunkInfo: chunkInfo
        });

    } catch (error) {
        console.error('Error processing audio chunk:', error);
        chrome.runtime.sendMessage({
            action: "status",
            text: "Error processing audio: " + error.message
        });
    }
}

function stopRecording() {
    try {
        console.log('Stopping recording');
        isRecording = false;

        if (recordingInterval) {
            clearInterval(recordingInterval);
            recordingInterval = null;
        }

        if (mediaRecorder && mediaRecorder.state !== "inactive") {
            mediaRecorder.stop();
        }

        if (mediaStream) {
            mediaStream.getTracks().forEach(track => track.stop());
            mediaStream = null;
        }

        // Reset state
        currentTabInfo = null;
        chunkNumber = 0;
        lastChunkAudio = null;
        chunks = [];

        updateStatus('Recording stopped');
        console.log('Recording stopped successfully');

    } catch (error) {
        console.error('Error stopping recording:', error);
    }
}

function updateStatus(message) {
    console.log('Status:', message);
    const statusElement = document.getElementById('status');
    if (statusElement) {
        statusElement.textContent = message;
    }
}

console.log('Enhanced offscreen document loaded with overlap support');