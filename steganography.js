export class AudioSteganography {
  constructor() {
    this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
  }

  async encodeFile(audioBuffer, fileData, filename) {
    // Convert filename to binary
    const filenameBinary = new TextEncoder().encode(filename);
    
    // Create header with file size and filename length
    const header = new Uint32Array([
      fileData.length,
      filenameBinary.length
    ]);
    
    // Combine header, filename, and file data
    const fullData = new Uint8Array(header.buffer.byteLength + filenameBinary.length + fileData.length);
    fullData.set(new Uint8Array(header.buffer), 0);
    fullData.set(filenameBinary, header.buffer.byteLength);
    fullData.set(fileData, header.buffer.byteLength + filenameBinary.length);
    
    // Convert to binary array
    const binaryData = [];
    for (let i = 0; i < fullData.length; i++) {
      for (let bit = 0; bit < 8; bit++) {
        binaryData.push((fullData[i] >> bit) & 1);
      }
    }
    
    // Get audio data
    const audioData = audioBuffer.getChannelData(0);
    const encodedData = new Float32Array(audioData);
    
    // Encode data
    for (let i = 0; i < binaryData.length; i++) {
      encodedData[i] = this._embedBit(audioData[i], binaryData[i]);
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

  async decodeFile(audioBuffer) {
    const audioData = audioBuffer.getChannelData(0);
    
    // Extract header (8 bytes for two Uint32 values)
    const headerBinary = [];
    for (let i = 0; i < 8 * 8; i++) {
      headerBinary.push(this._extractBit(audioData[i]));
    }
    
    // Convert header binary to Uint32Array
    const headerBytes = new Uint8Array(headerBinary.length / 8);
    for (let i = 0; i < headerBytes.length; i++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        byte |= (headerBinary[i * 8 + bit] << bit);
      }
      headerBytes[i] = byte;
    }
    const header = new Uint32Array(headerBytes.buffer);
    
    const fileSize = header[0];
    const filenameLength = header[1];
    
    // Extract filename
    const filenameBinary = [];
    const filenameStart = 8 * 8;
    for (let i = 0; i < filenameLength * 8; i++) {
      filenameBinary.push(this._extractBit(audioData[filenameStart + i]));
    }
    
    // Convert filename binary to string
    const filenameBytes = new Uint8Array(filenameLength);
    for (let i = 0; i < filenameLength; i++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        byte |= (filenameBinary[i * 8 + bit] << bit);
      }
      filenameBytes[i] = byte;
    }
    const filename = new TextDecoder().decode(filenameBytes);
    
    // Extract file data
    const fileBinary = [];
    const fileStart = filenameStart + filenameLength * 8;
    for (let i = 0; i < fileSize * 8; i++) {
      fileBinary.push(this._extractBit(audioData[fileStart + i]));
    }
    
    // Convert file binary to data
    const fileBytes = new Uint8Array(fileSize);
    for (let i = 0; i < fileSize; i++) {
      let byte = 0;
      for (let bit = 0; bit < 8; bit++) {
        byte |= (fileBinary[i * 8 + bit] << bit);
      }
      fileBytes[i] = byte;
    }
    
    return { data: fileBytes, filename };
  }

  _embedBit(sample, bit) {
    // Use LSB steganography
    return Math.floor(sample * 1000000) / 1000000 + (bit * 0.0000001);
  }

  _extractBit(sample) {
    return Math.round((sample * 10000000) % 10);
  }
}