import { AudioSteganography } from './steganography.js';

const stego = new AudioSteganography();

// DOM Elements
const imageInput = document.getElementById('imageInput');
const durationInput = document.getElementById('durationInput');
const frequencyInput = document.getElementById('frequencyInput');
const imagePreview = document.getElementById('imagePreview');
const generateBtn = document.getElementById('generateBtn');
const decodeBtn = document.getElementById('decodeBtn');
const outputAudio = document.getElementById('outputAudio');
const outputImage = document.getElementById('outputImage');
const downloadLink = document.getElementById('downloadLink');
const startRecordingBtn = document.getElementById('startRecording');
const stopRecordingBtn = document.getElementById('stopRecording');
const recordedAudio = document.getElementById('recordedAudio');
const recordingStatus = document.getElementById('recordingStatus');

let currentImageData = null;
let mediaRecorder = null;
let recordedChunks = [];

// Event Listeners
imageInput.addEventListener('change', handleImageInput);
generateBtn.addEventListener('click', handleGenerate);
decodeBtn.addEventListener('click', handleDecode);
startRecordingBtn.addEventListener('click', startRecording);
stopRecordingBtn.addEventListener('click', stopRecording);

async function handleImageInput(e) {
  const file = e.target.files[0];
  if (!file) return;

  const img = new Image();
  img.onload = () => {
    const canvas = document.createElement('canvas');
    canvas.width = img.width;
    canvas.height = img.height;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(img, 0, 0);
    currentImageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    imagePreview.src = canvas.toDataURL();
  };
  img.src = URL.createObjectURL(file);
}

async function handleGenerate() {
  if (!currentImageData) {
    alert('Please select an image file');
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
    
    // Encode image into the audio
    const encodedBuffer = await stego.encode(audioBuffer, currentImageData);
    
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
    
    const decodedImageData = await stego.decode(audioBuffer);
    
    // Display decoded image
    const ctx = outputImage.getContext('2d');
    outputImage.width = decodedImageData.width;
    outputImage.height = decodedImageData.height;
    ctx.putImageData(decodedImageData, 0, 0);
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
        const decodedImageData = await stego.decode(audioBuffer);
        const ctx = outputImage.getContext('2d');
        outputImage.width = decodedImageData.width;
        outputImage.height = decodedImageData.height;
        ctx.putImageData(decodedImageData, 0, 0);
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