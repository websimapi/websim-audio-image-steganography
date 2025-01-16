import { AudioSteganography } from './steganography.js';

const stego = new AudioSteganography();

// DOM Elements
const fileInput = document.getElementById('fileInput');
const durationInput = document.getElementById('durationInput');
const frequencyInput = document.getElementById('frequencyInput');
const filePreview = document.getElementById('filePreview');
const generateBtn = document.getElementById('generateBtn');
const decodeBtn = document.getElementById('decodeBtn');
const outputAudio = document.getElementById('outputAudio');
const outputFile = document.getElementById('outputFile');
const downloadLink = document.getElementById('downloadLink');
const downloadFileLink = document.getElementById('downloadFileLink');
const startRecordingBtn = document.getElementById('startRecording');
const stopRecordingBtn = document.getElementById('stopRecording');
const recordedAudio = document.getElementById('recordedAudio');
const recordingStatus = document.getElementById('recordingStatus');

let currentFileData = null;
let currentFileName = '';
let mediaRecorder = null;
let recordedChunks = [];

// Event Listeners
fileInput.addEventListener('change', handleFileInput);
generateBtn.addEventListener('click', handleGenerate);
decodeBtn.addEventListener('click', handleDecode);
startRecordingBtn.addEventListener('click', startRecording);
stopRecordingBtn.addEventListener('click', stopRecording);

async function handleFileInput(e) {
  const file = e.target.files[0];
  if (!file) return;

  currentFileName = file.name;
  
  // Read file as ArrayBuffer
  const reader = new FileReader();
  reader.onload = async (event) => {
    currentFileData = new Uint8Array(event.target.result);
    filePreview.textContent = `Selected file: ${file.name} (${formatFileSize(file.size)})`;
  };
  reader.readAsArrayBuffer(file);
}

async function handleGenerate() {
  if (!currentFileData) {
    alert('Please select a file');
    return;
  }

  try {
    const duration = parseFloat(durationInput.value);
    const frequency = parseFloat(frequencyInput.value);
    const sampleRate = 44100;
    
    // Generate carrier audio signal
    const audioBuffer = stego.audioContext.createBuffer(1, duration * sampleRate, sampleRate);
    const channelData = audioBuffer.getChannelData(0);
    
    // Generate sine wave
    for (let i = 0; i < channelData.length; i++) {
      channelData[i] = Math.sin(2 * Math.PI * frequency * i / sampleRate);
    }
    
    // Encode file into the audio
    const encodedBuffer = await stego.encodeFile(audioBuffer, currentFileData, currentFileName);
    
    // Convert to WAV and create download link
    const wavBlob = await audioBufferToWav(encodedBuffer);
    const url = URL.createObjectURL(wavBlob);
    
    outputAudio.src = url;
    downloadLink.href = url;
    downloadLink.download = 'encoded_audio.wav';
    downloadLink.classList.remove('hidden');
  } catch (error) {
    console.error('Generation failed:', error);
    alert('Generation failed. Please try again.');
  }
}

async function handleDecode() {
  if (!outputAudio.src) {
    alert('Please generate an audio file to decode');
    return;
  }

  try {
    const audioContext = new AudioContext();
    const response = await fetch(outputAudio.src);
    const arrayBuffer = await response.arrayBuffer();
    const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
    
    const { data, filename } = await stego.decodeFile(audioBuffer);
    
    // Create download link for decoded file
    const blob = new Blob([data]);
    const url = URL.createObjectURL(blob);
    
    downloadFileLink.href = url;
    downloadFileLink.download = filename;
    downloadFileLink.textContent = `Download decoded file: ${filename}`;
    downloadFileLink.classList.remove('hidden');
    
    outputFile.textContent = `Decoded file: ${filename} (${formatFileSize(data.length)})`;
  } catch (error) {
    console.error('Decoding failed:', error);
    alert('Decoding failed. Please try again.');
  }
}

async function startRecording() {
  try {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    mediaRecorder = new MediaRecorder(stream);
    recordedChunks = [];

    mediaRecorder.ondataavailable = (e) => {
      if (e.data.size > 0) {
        recordedChunks.push(e.data);
      }
    };

    mediaRecorder.onstop = async () => {
      const blob = new Blob(recordedChunks, { type: 'audio/wav' });
      const arrayBuffer = await blob.arrayBuffer();
      const audioContext = new AudioContext();
      const audioBuffer = await audioContext.decodeAudioData(arrayBuffer);
      
      // Auto-decode the recorded audio
      try {
        const { data, filename } = await stego.decodeFile(audioBuffer);
        const blob = new Blob([data]);
        const url = URL.createObjectURL(blob);
        
        downloadFileLink.href = url;
        downloadFileLink.download = filename;
        downloadFileLink.textContent = `Download decoded file: ${filename}`;
        downloadFileLink.classList.remove('hidden');
        
        outputFile.textContent = `Decoded file: ${filename} (${formatFileSize(data.length)})`;
      } catch (error) {
        console.error('Decoding recorded audio failed:', error);
        alert('Decoding recorded audio failed. Please try again.');
      }

      recordedAudio.src = URL.createObjectURL(blob);
    };

    mediaRecorder.start();
    startRecordingBtn.disabled = true;
    stopRecordingBtn.disabled = false;
    recordingStatus.textContent = "Recording in progress...";
  } catch (err) {
    console.error('Error accessing microphone:', err);
    alert('Could not access microphone. Please ensure microphone permissions are granted.');
  }
}

function stopRecording() {
  if (mediaRecorder && mediaRecorder.state !== 'inactive') {
    mediaRecorder.stop();
    mediaRecorder.stream.getTracks().forEach(track => track.stop());
    startRecordingBtn.disabled = false;
    stopRecordingBtn.disabled = true;
    recordingStatus.textContent = "Recording stopped. Processing...";
  }
}

function audioBufferToWav(audioBuffer) {
  const numberOfChannels = audioBuffer.numberOfChannels;
  const length = audioBuffer.length * numberOfChannels * 2;
  const buffer = new ArrayBuffer(44 + length);
  const view = new DataView(buffer);
  
  // Write WAV header
  writeString(view, 0, 'RIFF');
  view.setUint32(4, 36 + length, true);
  writeString(view, 8, 'WAVE');
  writeString(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true);
  view.setUint16(22, numberOfChannels, true);
  view.setUint32(24, audioBuffer.sampleRate, true);
  view.setUint32(28, audioBuffer.sampleRate * numberOfChannels * 2, true);
  view.setUint16(32, numberOfChannels * 2, true);
  view.setUint16(34, 16, true);
  writeString(view, 36, 'data');
  view.setUint32(40, length, true);

  // Write audio data
  const offset = 44;
  const channelData = [];
  for (let i = 0; i < numberOfChannels; i++) {
    channelData[i] = audioBuffer.getChannelData(i);
  }

  let index = 0;
  while (index < audioBuffer.length) {
    for (let i = 0; i < numberOfChannels; i++) {
      const sample = Math.max(-1, Math.min(1, channelData[i][index]));
      view.setInt16(offset + (index * numberOfChannels + i) * 2, sample * 0x7FFF, true);
    }
    index++;
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

function writeString(view, offset, string) {
  for (let i = 0; i < string.length; i++) {
    view.setUint8(offset + i, string.charCodeAt(i));
  }
}

function formatFileSize(size) {
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index++;
  }
  return `${size.toFixed(2)} ${units[index]}`;
}