import { AudioSteganography } from './steganography.js';

const stego = new AudioSteganography();

// DOM Elements
const audioInput = document.getElementById('audioInput');
const imageInput = document.getElementById('imageInput');
const audioPlayer = document.getElementById('audioPlayer');
const imagePreview = document.getElementById('imagePreview');
const encodeBtn = document.getElementById('encodeBtn');
const decodeBtn = document.getElementById('decodeBtn');
const outputAudio = document.getElementById('outputAudio');
const outputImage = document.getElementById('outputImage');
const downloadLink = document.getElementById('downloadLink');

let currentAudioBuffer = null;
let currentImageData = null;

// Event Listeners
audioInput.addEventListener('change', handleAudioInput);
imageInput.addEventListener('change', handleImageInput);
encodeBtn.addEventListener('click', handleEncode);
decodeBtn.addEventListener('click', handleDecode);

async function handleAudioInput(e) {
  const file = e.target.files[0];
  if (!file) return;

  const arrayBuffer = await file.arrayBuffer();
  currentAudioBuffer = await stego.audioContext.decodeAudioData(arrayBuffer);
  
  const url = URL.createObjectURL(file);
  audioPlayer.src = url;
}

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

async function handleEncode() {
  if (!currentAudioBuffer || !currentImageData) {
    alert('Please select both audio and image files');
    return;
  }

  try {
    const encodedBuffer = await stego.encode(currentAudioBuffer, currentImageData);
    
    // Convert AudioBuffer to WAV and create download link
    const wavBlob = await audioBufferToWav(encodedBuffer);
    const url = URL.createObjectURL(wavBlob);
    
    outputAudio.src = url;
    downloadLink.href = url;
    downloadLink.download = 'encoded_audio.wav';
    downloadLink.classList.remove('hidden');
  } catch (error) {
    console.error('Encoding failed:', error);
    alert('Encoding failed. Please try again.');
  }
}

async function handleDecode() {
  if (!currentAudioBuffer) {
    alert('Please select an audio file to decode');
    return;
  }

  try {
    const decodedImageData = await stego.decode(currentAudioBuffer);
    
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