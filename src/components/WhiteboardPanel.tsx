/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useRef, useState, useEffect } from 'react';
import { Pencil, Eraser, Trash2, Palette, Download, Share2 } from 'lucide-react';
import { WhiteboardStroke, Point } from '../types.js';

interface WhiteboardPanelProps {
  meetingId: string;
  senderId: string;
  ws: WebSocket | null;
  strokes: WhiteboardStroke[];
  onAddStroke: (stroke: WhiteboardStroke) => void;
  onClearStrokes: () => void;
  isHost: boolean;
}

export default function WhiteboardPanel({
  meetingId,
  senderId,
  ws,
  strokes,
  onAddStroke,
  onClearStrokes,
  isHost
}: WhiteboardPanelProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const contextRef = useRef<CanvasRenderingContext2D | null>(null);
  const [isDrawing, setIsDrawing] = useState(false);
  const [color, setColor] = useState('#0B5CFF'); // Default Zoom Blue
  const [lineWidth, setLineWidth] = useState(4);
  const [isEraser, setIsEraser] = useState(false);
  
  const currentStrokeRef = useRef<{ points: Point[] } | null>(null);

  // Initialize Canvas
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    // Set display size
    const rect = canvas.getBoundingClientRect();
    canvas.width = rect.width * 2; // For high DPI displays
    canvas.height = rect.height * 2;
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;

    const context = canvas.getContext('2d');
    if (!context) return;
    
    context.scale(2, 2);
    context.lineCap = 'round';
    context.lineJoin = 'round';
    contextRef.current = context;

    // Re-draw all existing strokes
    redrawAll(strokes);
  }, []);

  // Re-draw whenever external/internal strokes list updates
  useEffect(() => {
    redrawAll(strokes);
  }, [strokes]);

  // Handle Resize
  useEffect(() => {
    const handleResize = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const rect = canvas.getBoundingClientRect();
      
      // Save canvas contents
      const tempCanvas = document.createElement('canvas');
      tempCanvas.width = canvas.width;
      tempCanvas.height = canvas.height;
      const tempCtx = tempCanvas.getContext('2d');
      if (tempCtx) {
        tempCtx.drawImage(canvas, 0, 0);
      }

      // Resize
      canvas.width = rect.width * 2;
      canvas.height = rect.height * 2;
      canvas.style.width = `${rect.width}px`;
      canvas.style.height = `${rect.height}px`;

      const context = canvas.getContext('2d');
      if (context) {
        context.scale(2, 2);
        context.lineCap = 'round';
        context.lineJoin = 'round';
        contextRef.current = context;
        redrawAll(strokes);
      }
    };

    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [strokes]);

  const redrawAll = (strokesToDraw: WhiteboardStroke[]) => {
    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (!canvas || !context) return;

    // Clear full canvas
    context.clearRect(0, 0, canvas.width, canvas.height);

    // Draw each stroke
    strokesToDraw.forEach(stroke => {
      if (stroke.points.length < 1) return;

      context.beginPath();
      context.strokeStyle = stroke.isEraser ? '#FFFFFF' : stroke.color;
      context.lineWidth = stroke.width;

      const firstPoint = stroke.points[0];
      context.moveTo(firstPoint.x, firstPoint.y);

      for (let i = 1; i < stroke.points.length; i++) {
        const point = stroke.points[i];
        context.lineTo(point.x, point.y);
      }
      context.stroke();
    });
  };

  const startDrawing = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (!canvas || !context) return;

    e.preventDefault();

    // Get coordinates
    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;

    if ('touches' in e) {
      if (e.touches.length === 0) return;
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    context.beginPath();
    context.moveTo(x, y);
    context.strokeStyle = isEraser ? '#FFFFFF' : color;
    context.lineWidth = lineWidth;
    
    setIsDrawing(true);
    
    const newPoint = { x, y };
    currentStrokeRef.current = { points: [newPoint] };
  };

  const draw = (e: React.MouseEvent<HTMLCanvasElement> | React.TouchEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !currentStrokeRef.current) return;

    const canvas = canvasRef.current;
    const context = contextRef.current;
    if (!canvas || !context) return;

    e.preventDefault();

    const rect = canvas.getBoundingClientRect();
    let clientX, clientY;

    if ('touches' in e) {
      if (e.touches.length === 0) return;
      clientX = e.touches[0].clientX;
      clientY = e.touches[0].clientY;
    } else {
      clientX = e.clientX;
      clientY = e.clientY;
    }

    const x = clientX - rect.left;
    const y = clientY - rect.top;

    context.lineTo(x, y);
    context.stroke();

    const newPoint = { x, y };
    currentStrokeRef.current.points.push(newPoint);
  };

  const stopDrawing = () => {
    if (!isDrawing || !currentStrokeRef.current) return;
    setIsDrawing(false);

    const currentStroke = currentStrokeRef.current;
    currentStrokeRef.current = null;

    if (currentStroke.points.length > 0) {
      const finishedStroke: WhiteboardStroke = {
        id: `stroke-${Date.now()}-${Math.random().toString(36).substr(2, 4)}`,
        points: currentStroke.points,
        color: color,
        width: lineWidth,
        isEraser: isEraser
      };

      // Add stroke to local state
      onAddStroke(finishedStroke);

      // Emit stroke over WebSocket
      if (ws && ws.readyState === WebSocket.OPEN) {
        ws.send(JSON.stringify({
          type: 'whiteboard_stroke',
          meetingId,
          senderId,
          payload: finishedStroke
        }));
      }
    }
  };

  const clearCanvas = () => {
    onClearStrokes();

    // Notify others over websocket
    if (ws && ws.readyState === WebSocket.OPEN) {
      ws.send(JSON.stringify({
        type: 'whiteboard_clear',
        meetingId,
        senderId,
        payload: null
      }));
    }
  };

  const downloadWhiteboard = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    
    // Create link and download
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.download = `zoom-whiteboard-${meetingId}.png`;
    link.href = dataUrl;
    link.click();
  };

  return (
    <div className="flex flex-col h-full bg-slate-50 border border-gray-200 rounded-xl overflow-hidden shadow-inner">
      {/* Tool bar */}
      <div className="flex flex-wrap items-center justify-between p-3 bg-white border-b border-gray-200 gap-3">
        {/* Draw options */}
        <div className="flex items-center space-x-1.5 bg-gray-100 p-1 rounded-lg">
          <button
            onClick={() => setIsEraser(false)}
            className={`p-2 rounded-md transition duration-150 ${!isEraser ? 'bg-[#0B5CFF] text-white' : 'text-gray-600 hover:bg-gray-200'}`}
            title="Pencil Tool"
          >
            <Pencil className="w-4 h-4" />
          </button>
          <button
            onClick={() => setIsEraser(true)}
            className={`p-2 rounded-md transition duration-150 ${isEraser ? 'bg-[#0B5CFF] text-white' : 'text-gray-600 hover:bg-gray-200'}`}
            title="Eraser Tool"
          >
            <Eraser className="w-4 h-4" />
          </button>
        </div>

        {/* Color Palette (Disabled if Eraser) */}
        {!isEraser && (
          <div className="flex items-center space-x-1.5">
            <span className="text-xs text-gray-400"><Palette className="w-3.5 h-3.5" /></span>
            {['#0B5CFF', '#F22424', '#009B1A', '#000000', '#F5A623'].map(c => (
              <button
                key={c}
                onClick={() => setColor(c)}
                className={`w-6 h-6 rounded-full border-2 transition transform hover:scale-110 ${color === c ? 'border-gray-800 scale-105' : 'border-transparent'}`}
                style={{ backgroundColor: c }}
              />
            ))}
          </div>
        )}

        {/* Thickness */}
        <div className="flex items-center space-x-2">
          <span className="text-xs text-gray-500 font-semibold">Size</span>
          <input
            type="range"
            min="2"
            max="20"
            value={lineWidth}
            onChange={(e) => setLineWidth(Number(e.target.value))}
            className="w-16 h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-[#0B5CFF]"
          />
          <span className="text-xs text-gray-500 w-4 text-center font-bold">{lineWidth}</span>
        </div>

        {/* Actions */}
        <div className="flex items-center space-x-1.5 ml-auto">
          <button
            onClick={downloadWhiteboard}
            className="flex items-center space-x-1 px-3 py-1.5 text-xs text-gray-600 hover:bg-gray-100 rounded-lg border border-gray-200 font-semibold transition"
            title="Download Canvas as PNG"
          >
            <Download className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Export</span>
          </button>
          
          {(isHost || strokes.length > 0) && (
            <button
              onClick={clearCanvas}
              className="flex items-center space-x-1 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50 rounded-lg border border-red-100 font-semibold transition"
              title="Clear Whiteboard for All"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Clear All</span>
            </button>
          )}
        </div>
      </div>

      {/* Canvas Area */}
      <div className="flex-1 relative bg-white cursor-crosshair overflow-hidden">
        <canvas
          ref={canvasRef}
          onMouseDown={startDrawing}
          onMouseMove={draw}
          onMouseUp={stopDrawing}
          onMouseLeave={stopDrawing}
          onTouchStart={startDrawing}
          onTouchMove={draw}
          onTouchEnd={stopDrawing}
          className="absolute inset-0 block touch-none"
        />
        {strokes.length === 0 && (
          <div className="absolute inset-0 flex flex-col items-center justify-center text-gray-300 pointer-events-none select-none p-4">
            <Share2 className="w-10 h-10 mb-2 opacity-35" />
            <p className="text-sm font-semibold opacity-60">Collaborative Whiteboard</p>
            <p className="text-xs mt-1 text-center opacity-40">Anything you draw here will instantly synchronize with other users in the room.</p>
          </div>
        )}
      </div>
    </div>
  );
}
