// Quick script to generate PWA icons as simple colored squares with text
// Run: node generate-icons.js

const fs = require('fs');
const path = require('path');

// Create a minimal 1x1 PNG with the brand color (placeholder)
// For production, replace with real designed icons
function createMinimalPNG(size) {
  // PNG header + IHDR + IDAT (solid #ff5733 fill) + IEND
  // This creates a valid but very basic PNG
  // For a real app, use a proper icon design tool

  const { createCanvas } = (() => {
    try { return require('canvas'); } catch { return {}; }
  })();

  if (createCanvas) {
    const canvas = createCanvas(size, size);
    const ctx = canvas.getContext('2d');

    // Background
    ctx.fillStyle = '#ff5733';
    ctx.beginPath();
    ctx.roundRect(0, 0, size, size, size * 0.2);
    ctx.fill();

    // House icon (simplified)
    ctx.fillStyle = 'white';
    const cx = size / 2;
    const cy = size / 2;
    const s = size * 0.3;

    // Roof triangle
    ctx.beginPath();
    ctx.moveTo(cx, cy - s);
    ctx.lineTo(cx + s, cy);
    ctx.lineTo(cx - s, cy);
    ctx.closePath();
    ctx.fill();

    // House body
    ctx.fillRect(cx - s * 0.7, cy, s * 1.4, s * 0.9);

    // Door
    ctx.fillStyle = '#ff5733';
    ctx.fillRect(cx - s * 0.2, cy + s * 0.3, s * 0.4, s * 0.6);

    return canvas.toBuffer('image/png');
  }

  // Fallback: create a minimal valid PNG (1x1 orange pixel, scaled)
  console.log(`⚠️  'canvas' package not installed. Creating placeholder icon (${size}x${size}).`);
  console.log('   For proper icons, install canvas: npm install canvas');
  console.log('   Or replace icon-192.png and icon-512.png with designed icons.');

  // Minimal 1x1 PNG (orange)
  const buf = Buffer.from([
    0x89,0x50,0x4E,0x47,0x0D,0x0A,0x1A,0x0A, // PNG signature
    0x00,0x00,0x00,0x0D,0x49,0x48,0x44,0x52, // IHDR
    0x00,0x00,0x00,0x01,0x00,0x00,0x00,0x01, // 1x1
    0x08,0x02,0x00,0x00,0x00,0x90,0x77,0x53, // 8-bit RGB
    0xDE,0x00,0x00,0x00,0x0C,0x49,0x44,0x41, // IDAT
    0x54,0x08,0xD7,0x63,0xF8,0xCF,0x40,0x00, // compressed
    0x00,0x00,0x03,0x00,0x01,0x36,0x71,0x39, //
    0xCA,0x00,0x00,0x00,0x00,0x49,0x45,0x4E, // IEND
    0x44,0xAE,0x42,0x60,0x82
  ]);
  return buf;
}

const icon192 = createMinimalPNG(192);
const icon512 = createMinimalPNG(512);

fs.writeFileSync(path.join(__dirname, 'icon-192.png'), icon192);
fs.writeFileSync(path.join(__dirname, 'icon-512.png'), icon512);
console.log('✅ PWA icons created: icon-192.png, icon-512.png');
