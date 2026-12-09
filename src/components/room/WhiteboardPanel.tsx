import React, { useEffect, useRef, useState } from 'react';
import {
  Pencil,
  Highlighter,
  Minus,
  Square,
  Circle,
  Type,
  Eraser,
  Undo2,
  Trash2,
  Download,
  X,
} from 'lucide-react';
import { WhiteboardStroke } from '../../types/meetsphere';

interface WhiteboardPanelProps {
  strokes: WhiteboardStroke[];
  userId: string;
  canDraw: boolean;
  onAddStroke: (stroke: WhiteboardStroke) => void;
  onUndo: () => void;
  onClear: () => void;
  onClose: () => void;
}

type Tool = WhiteboardStroke['tool'];

const COLORS = ['#161B21', '#15E8D8', '#15E8D8', '#FF5A5F', '#E37400', '#8430CE'];
const SIZES = [3, 6, 12];

export const WhiteboardPanel: React.FC<WhiteboardPanelProps> = ({
  strokes,
  userId,
  canDraw,
  onAddStroke,
  onUndo,
  onClear,
  onClose,
}) => {
  const [tool, setTool] = useState<Tool>('pen');
  const [color, setColor] = useState('#15E8D8');
  const [size, setSize] = useState(3);
  const [draftStroke, setDraftStroke] = useState<WhiteboardStroke | null>(null);
  const [textPrompt, setTextPrompt] = useState<{ x: number; y: number } | null>(null);
  const [textValue, setTextValue] = useState('');

  const canvasRef = useRef<HTMLCanvasElement>(null);

  const drawStroke = (ctx: CanvasRenderingContext2D, s: WhiteboardStroke, w: number, h: number) => {
    if (!s.points.length) return;
    const toPx = (pt: { x: number; y: number }) => ({
      x: (pt.x / 1000) * w,
      y: (pt.y / 600) * h,
    });

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = s.tool === 'eraser' ? '#FFFFFF' : s.color;
    ctx.fillStyle = s.color;
    ctx.globalAlpha = s.tool === 'highlighter' ? 0.32 : 1;
    ctx.lineWidth = s.tool === 'highlighter' ? s.size * 3.2 : s.tool === 'eraser' ? s.size * 4 : s.size;

    const p0 = toPx(s.points[0]);
    const pLast = toPx(s.points[s.points.length - 1]);

    if (s.tool === 'pen' || s.tool === 'highlighter' || s.tool === 'eraser') {
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      for (let i = 1; i < s.points.length; i++) {
        const pt = toPx(s.points[i]);
        ctx.lineTo(pt.x, pt.y);
      }
      if (s.points.length === 1) ctx.lineTo(p0.x + 0.5, p0.y + 0.5);
      ctx.stroke();
    } else if (s.tool === 'line') {
      ctx.beginPath();
      ctx.moveTo(p0.x, p0.y);
      ctx.lineTo(pLast.x, pLast.y);
      ctx.stroke();
    } else if (s.tool === 'rect') {
      ctx.strokeRect(p0.x, p0.y, pLast.x - p0.x, pLast.y - p0.y);
    } else if (s.tool === 'circle') {
      const rx = Math.abs(pLast.x - p0.x) / 2;
      const ry = Math.abs(pLast.y - p0.y) / 2;
      const cx = Math.min(p0.x, pLast.x) + rx;
      const cy = Math.min(p0.y, pLast.y) + ry;
      ctx.beginPath();
      ctx.ellipse(cx, cy, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      ctx.stroke();
    } else if (s.tool === 'text' && s.text) {
      ctx.font = `500 ${Math.max(14, s.size * 3.5)}px Inter, sans-serif`;
      ctx.fillText(s.text, p0.x, p0.y);
    }
    ctx.restore();
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    // Subtle alignment dot grid
    ctx.fillStyle = '#E2E8F0';
    for (let gx = 25; gx < canvas.width; gx += 32) {
      for (let gy = 25; gy < canvas.height; gy += 32) {
        ctx.fillRect(gx, gy, 1.5, 1.5);
      }
    }

    for (const s of strokes) {
      drawStroke(ctx, s, canvas.width, canvas.height);
    }
    if (draftStroke) {
      drawStroke(ctx, draftStroke, canvas.width, canvas.height);
    }
  }, [strokes, draftStroke]);

  const getNormalizedPoint = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: Math.round(((e.clientX - rect.left) / rect.width) * 1000),
      y: Math.round(((e.clientY - rect.top) / rect.height) * 600),
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!canDraw) return;
    const pt = getNormalizedPoint(e);
    if (tool === 'text') {
      setTextPrompt(pt);
      setTextValue('');
      return;
    }
    e.currentTarget.setPointerCapture(e.pointerId);
    setDraftStroke({
      id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
      authorId: userId,
      tool,
      color,
      size,
      points: [pt],
    });
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!draftStroke) return;
    const pt = getNormalizedPoint(e);
    setDraftStroke((prev) => {
      if (!prev) return null;
      if (prev.tool === 'line' || prev.tool === 'rect' || prev.tool === 'circle') {
        return { ...prev, points: [prev.points[0], pt] };
      }
      return { ...prev, points: [...prev.points, pt] };
    });
  };

  const handlePointerUp = () => {
    if (!draftStroke) return;
    onAddStroke(draftStroke);
    setDraftStroke(null);
  };

  const submitText = (e: React.FormEvent) => {
    e.preventDefault();
    if (textPrompt && textValue.trim()) {
      onAddStroke({
        id: `st-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        authorId: userId,
        tool: 'text',
        color,
        size,
        points: [textPrompt],
        text: textValue.trim(),
      });
    }
    setTextPrompt(null);
    setTextValue('');
  };

  const exportPng = () => {
    if (!canvasRef.current) return;
    const url = canvasRef.current.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = url;
    a.download = `meetsphere-whiteboard-${Date.now()}.png`;
    a.click();
  };

  const toolItems: { id: Tool; icon: React.ReactNode; label: string }[] = [
    { id: 'pen', icon: <Pencil className="w-4 h-4" />, label: 'Pen' },
    { id: 'highlighter', icon: <Highlighter className="w-4 h-4" />, label: 'Highlighter' },
    { id: 'line', icon: <Minus className="w-4 h-4" />, label: 'Line' },
    { id: 'rect', icon: <Square className="w-4 h-4" />, label: 'Rectangle' },
    { id: 'circle', icon: <Circle className="w-4 h-4" />, label: 'Circle' },
    { id: 'text', icon: <Type className="w-4 h-4" />, label: 'Text' },
    { id: 'eraser', icon: <Eraser className="w-4 h-4" />, label: 'Eraser' },
  ];

  return (
    <div className="w-full h-full flex flex-col rounded-xl bg-white border border-[#2D3743] overflow-hidden shadow-lg">
      {/* Top Whiteboard Toolbar */}
      <div className="px-2.5 sm:px-4 py-2 bg-[#F8FAFD] border-b border-[#DADCE0] flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1 sm:gap-1.5">
          <span className="hidden md:inline text-xs font-semibold text-[#161B21] mr-2">
            Collaborative Whiteboard
          </span>
          {toolItems.map((item) => (
            <button
              key={item.id}
              type="button"
              disabled={!canDraw}
              onClick={() => setTool(item.id)}
              title={item.label}
              className={`p-2 rounded-lg transition-colors ${
                tool === item.id
                  ? 'bg-[#E8F0FE] text-[#15E8D8]'
                  : 'text-[#5F6368] hover:bg-[#F1F3F4] disabled:opacity-40'
              }`}
            >
              {item.icon}
            </button>
          ))}

          <div className="h-5 w-px bg-[#DADCE0] mx-1" />

          {COLORS.map((c) => (
            <button
              key={c}
              type="button"
              disabled={!canDraw}
              onClick={() => setColor(c)}
              aria-label={`Color ${c}`}
              style={{ backgroundColor: c }}
              className={`w-5 h-5 rounded-full transition-transform ${
                color === c ? 'ring-2 ring-offset-2 ring-[#15E8D8] scale-110' : ''
              }`}
            />
          ))}

          <div className="h-5 w-px bg-[#DADCE0] mx-1" />

          {SIZES.map((s) => (
            <button
              key={s}
              type="button"
              disabled={!canDraw}
              onClick={() => setSize(s)}
              title={`Stroke ${s}px`}
              className={`w-7 h-7 rounded-lg flex items-center justify-center ${
                size === s ? 'bg-[#E8F0FE]' : 'hover:bg-[#F1F3F4]'
              }`}
            >
              <span
                style={{ width: s + 3, height: s + 3 }}
                className="rounded-full bg-[#161B21] block"
              />
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5">
          {!canDraw && (
            <span className="text-xs text-[#FF5A5F] mr-2">
              View only (disabled by host)
            </span>
          )}
          <button
            type="button"
            disabled={!canDraw}
            onClick={onUndo}
            title="Undo"
            className="p-2 rounded-lg text-[#5F6368] hover:bg-[#F1F3F4] disabled:opacity-40"
          >
            <Undo2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            disabled={!canDraw}
            onClick={onClear}
            title="Clear board"
            className="p-2 rounded-lg text-[#5F6368] hover:text-[#FF5A5F] hover:bg-[#FCE8E6] disabled:opacity-40"
          >
            <Trash2 className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={exportPng}
            title="Download PNG"
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-[#DADCE0] text-xs font-medium text-[#161B21] hover:bg-[#F1F3F4]"
          >
            <Download className="w-3.5 h-3.5" /> PNG
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close whiteboard"
            className="p-1.5 rounded-full text-[#5F6368] hover:bg-[#F1F3F4]"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Canvas Surface */}
      <div className="relative flex-1 bg-white overflow-hidden">
        <canvas
          ref={canvasRef}
          width={1000}
          height={600}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          className={`w-full h-full touch-none ${canDraw ? 'cursor-crosshair' : 'cursor-default'}`}
        />

        {textPrompt && (
          <form
            onSubmit={submitText}
            style={{
              left: `${(textPrompt.x / 1000) * 100}%`,
              top: `${(textPrompt.y / 600) * 100}%`,
            }}
            className="absolute z-10 -translate-y-1/2 flex items-center gap-1 bg-white border border-[#15E8D8] rounded-lg shadow-md p-1"
          >
            <input
              type="text"
              autoFocus
              value={textValue}
              onChange={(e) => setTextValue(e.target.value)}
              placeholder="Type text..."
              className="px-2 py-1 text-xs text-[#161B21] focus:outline-none w-40"
            />
            <button
              type="submit"
              className="px-2 py-1 rounded bg-[#15E8D8] text-[#0B1418] font-semibold text-xs font-medium"
            >
              Add
            </button>
          </form>
        )}
      </div>
    </div>
  );
};
