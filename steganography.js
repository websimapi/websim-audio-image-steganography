export class AudioSteganography {
  constructor() {
    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }

  async encode(audioBuffer, imageData) {
    // Convert image data to binary string
    const binaryData = this._imageToBinary(imageData);
    
    // Get audio data
    const audioData = audioBuffer.getChannelData(0);
    const encodedData = new Float32Array(audioData);
    
    // Embed image size information at the start
    const sizeInfo = new Uint32Array([imageData.width, imageData.height]);
    const sizeBytes = new Uint8Array(sizeInfo.buffer);
    
    // Encode size information
    for (let i = 0; i < sizeBytes.length; i++) {
      for (let bit = 0; bit < 8; bit++) {
        const value = (sizeBytes[i] >> bit) & 1;
        encodedData[i * 8 + bit] = this._embedBit(audioData[i * 8 + bit], value);
      }
    }
    
    // Encode image data
    const startIndex = sizeBytes.length * 8;
    for (let i = 0; i < binaryData.length; i++) {
      encodedData[startIndex + i] = this._embedBit(audioData[startIndex + i], binaryData[i]);
    }
    
    // Create new audio buffer with encoded data
    const encodedBuffer = this.audioContext.createBuffer(
      audioBuffer.numberOfChannels,
      audioBuffer.length,
      audioBuffer.sampleRate
    );
    encodedBuffer.getChannelData(0).set(encodedData);
    
    return encodedBuffer;
  }

  async decode(audioBuffer) {
    const audioData = audioBuffer.getChannelData(0);
    
    // Extract size information
    const sizeBytes = new Uint8Array(8);
    for (let i = 0; i < sizeBytes.length; i++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        byte |= (this._extractBit(audioData[i * 8 + bit]) << bit);
      }
      sizeBytes[i] = byte;
    }
    
    const sizeInfo = new Uint32Array(sizeBytes.buffer);
    const width = sizeInfo[0];
    const height = sizeInfo[1];
    
    // Extract image data
    const startIndex = sizeBytes.length * 8;
    const binaryData = [];
    for (let i = 0; i < width * height * 4; i++) {
      binaryData.push(this._extractBit(audioData[startIndex + i]));
    }
    
    return this._binaryToImage(binaryData, width, height);
  }

  _embedBit(sample, bit) {
    // Use LSB steganography
    return Math.floor(sample * 1000000) / 1000000 + (bit * 0.0000001);
  }

  _extractBit(sample) {
    return Math.round((sample * 10000000) % 10);
  }

  _imageToBinary(imageData) {
    const binary = [];
    const data = imageData.data;
    
    for (let i = 0; i < data.length; i++) {
      binary.push(data[i] & 1);
    }
    
    return binary;
  }

  _binaryToImage(binary, width, height) {
    const imageData = new ImageData(width, height);
    const data = imageData.data;
    
    for (let i = 0; i < binary.length; i++) {
      data[i] = binary[i] * 255;
    }
    
    return imageData;
  }
}