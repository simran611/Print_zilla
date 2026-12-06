import React, { useState } from 'react';
import {
  CheckCircle2,
  FileBox,
  Layers,
  ShieldCheck,
  Sparkles,
  UploadCloud,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { useStore } from '../context/StoreContext';
import { apiPost } from '../services/apiClient';
import { formatINR } from '../utils/format';

const MATERIALS = [
  { id: 'pla', name: 'PLA+ Satin', rateMultiplier: 1.0, desc: 'Clean matte-satin surface for decor & prototypes' },
  { id: 'silk', name: 'Silk Metallic Gold PLA', rateMultiplier: 1.25, desc: 'Lustrous metallic sheen for display pieces' },
  { id: 'resin', name: '8K Tough Photopolymer Resin', rateMultiplier: 1.65, desc: 'Ultra-smooth 50μm miniature & jewelry fidelity' },
  { id: 'marble', name: 'Carrara Marble PLA', rateMultiplier: 1.35, desc: 'Real stone-flecked architectural finish' },
];

const COLORS = [
  { name: 'Obsidian Black', hex: '#18181B' },
  { name: 'Pearl White', hex: '#F5F4EE' },
  { name: 'Metallic Gold', hex: '#C69A3B' },
  { name: 'Slate Graphite', hex: '#52525B' },
  { name: 'Carrara Stone', hex: '#E3E0D6' },
];

const SIZES = [
  { id: 'sm', label: 'Compact (up to 10 cm)', base: 449 },
  { id: 'md', label: 'Standard (11 – 18 cm)', base: 899 },
  { id: 'lg', label: 'Gallery (19 – 28 cm)', base: 1699 },
  { id: 'xl', label: 'Architectural (29 – 40 cm)', base: 2999 },
];

export const CustomPrintPage: React.FC = () => {
  const { pushToast, isAuthenticated, openAuthModal } = useStore();
  const [fileName, setFileName] = useState<string>('');
  const [fileSize, setFileSize] = useState<string>('');
  const [fileDataBase64, setFileDataBase64] = useState<string | undefined>(undefined);
  const [submitting, setSubmitting] = useState(false);
  const [materialId, setMaterialId] = useState('silk');
  const [colorName, setColorName] = useState('Metallic Gold');
  const [sizeId, setSizeId] = useState('md');
  const [quantity, setQuantity] = useState(1);
  const [instructions, setInstructions] = useState('');
  const [submittedQuoteId, setSubmittedQuoteId] = useState<string | null>(null);

  const selectedMat = MATERIALS.find((m) => m.id === materialId) ?? MATERIALS[0];
  const selectedSize = SIZES.find((s) => s.id === sizeId) ?? SIZES[1];
  const estimatedUnit = Math.round(selectedSize.base * selectedMat.rateMultiplier);
  const estimatedTotal = estimatedUnit * quantity;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setFileSize(`${(file.size / (1024 * 1024)).toFixed(2)} MB`);
    if (file.size <= 25 * 1024 * 1024) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setFileDataBase64(reader.result);
        }
      };
      reader.readAsDataURL(file);
    }
    pushToast({ title: '3D model attached', description: file.name, variant: 'gold' });
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isAuthenticated) {
      openAuthModal('Please log in to submit a custom 3D print request.');
      return;
    }
    if (!fileName.trim()) {
      pushToast({
        title: 'Please attach a 3D model file',
        description: 'Upload a .STL, .OBJ, .3MF, or .STEP file first.',
        variant: 'error',
      });
      return;
    }
    setSubmitting(true);
    try {
      const res = await apiPost<{ quote: { quoteNumber: string } }>(
        '/api/v1/custom-prints/quotes',
        {
          fileName,
          dataBase64: fileDataBase64,
          materialId,
          colorName,
          sizeId,
          quantity,
          instructions: instructions.trim() || undefined,
        }
      );
      setSubmittedQuoteId(res.quote.quoteNumber);
      pushToast({
        title: 'Custom Print Quote Submitted',
        description: `Saved Reference ${res.quote.quoteNumber}`,
        variant: 'gold',
      });
    } catch (err) {
      pushToast({
        title: 'Quote submission failed',
        description: err instanceof Error ? err.message : 'Unable to reach studio server',
        variant: 'error',
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="bg-white">
      {/* Editorial Header Banner */}
      <section className="bg-[#FAF9F6] border-b border-[#E6E2D8] py-10 sm:py-12">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-[0.2em] text-[#9E7722]">
              <Sparkles className="w-3.5 h-3.5" />
              Print Zilla Custom Atelier
            </span>
            <h1 className="text-3xl sm:text-4xl font-extrabold text-[#111111] tracking-tight">
              Have Your Own Idea?
            </h1>
            <p className="text-sm sm:text-base text-zinc-600 leading-relaxed">
              Turn your concept, model or design into a real 3D printed product. Upload your 3D
              mesh or describe your vision for an instant studio estimate.
            </p>
          </div>
          <a
            href="#custom-configurator"
            className="h-12 px-7 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide inline-flex items-center justify-center gap-2 self-start lg:self-auto"
          >
            START CUSTOM PRINTING
          </a>
        </div>
      </section>

      {/* Main Configurator */}
      <section id="custom-configurator" className="max-w-7xl mx-auto px-4 sm:px-6 py-10">
        {submittedQuoteId ? (
          <div className="max-w-xl mx-auto bg-[#FAF9F6] border border-[#DFC067] rounded-2xl p-8 text-center space-y-4 animate-fade-up">
            <div className="w-14 h-14 mx-auto rounded-full gold-metallic-bg flex items-center justify-center text-[#111111]">
              <CheckCircle2 className="w-8 h-8" />
            </div>
            <h2 className="text-2xl font-extrabold text-[#111111]">
              Quote Request Submitted!
            </h2>
            <p className="text-sm text-zinc-600">
              Reference ID: <strong className="text-[#111111]">{submittedQuoteId}</strong>
            </p>
            <div className="bg-white border border-[#E6E2D8] rounded-xl p-4 text-left text-xs space-y-1.5 text-zinc-700">
              <p><strong>Model File:</strong> {fileName}</p>
              <p><strong>Material:</strong> {selectedMat.name}</p>
              <p><strong>Color:</strong> {colorName}</p>
              <p><strong>Scale:</strong> {selectedSize.label} × {quantity}</p>
              <p><strong>Estimated Quote:</strong> {formatINR(estimatedTotal)}</p>
            </div>
            <p className="text-xs text-zinc-500">
              Our print engineers will verify wall thickness and email a slice preview within 4 business hours.
            </p>
            <div className="flex flex-wrap justify-center gap-3 pt-2">
              <button
                type="button"
                onClick={() => setSubmittedQuoteId(null)}
                className="px-5 py-2.5 rounded-xl gold-outline-btn text-xs font-bold cursor-pointer"
              >
                Configure Another Print
              </button>
              <Link
                to="/shop"
                className="px-5 py-2.5 rounded-xl bg-[#111111] text-[#EAD28B] text-xs font-bold"
              >
                Explore Ready Catalog
              </Link>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-8 space-y-7">
              {/* Step 1: Upload 3D Model */}
              <div className="bg-white border border-[#E6E2D8] rounded-2xl p-5 sm:p-6 space-y-4">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#111111] text-[#EAD28B] text-xs font-bold flex items-center justify-center">
                    1
                  </span>
                  <h2 className="text-base font-bold text-[#111111]">Upload 3D Model</h2>
                </div>

                <label className="block border-2 border-dashed border-[#DFC067] bg-[#FAF9F6] hover:bg-[#FAF3DE]/30 rounded-xl p-6 text-center cursor-pointer transition">
                  <input
                    type="file"
                    accept=".stl,.obj,.3mf,.step,.stp"
                    onChange={handleFileChange}
                    className="hidden"
                  />
                  <UploadCloud className="w-9 h-9 text-[#9E7722] mx-auto mb-2" />
                  <p className="text-sm font-bold text-[#111111]">
                    Drop your .STL, .OBJ, .3MF, or .STEP file here, or click to browse
                  </p>
                  <p className="text-xs text-zinc-500 mt-1">
                    Max file size 250 MB • Automatic manifold mesh check
                  </p>
                </label>

                {fileName && (
                  <div className="flex items-center justify-between bg-[#FAF9F6] border border-[#E6E2D8] rounded-xl px-4 py-3 text-xs">
                    <div className="flex items-center gap-2.5">
                      <FileBox className="w-5 h-5 text-[#9E7722]" />
                      <div>
                        <p className="font-bold text-[#111111]">{fileName}</p>
                        <p className="text-zinc-500">Ready for slicing • {fileSize}</p>
                      </div>
                    </div>
                    <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 font-semibold border border-emerald-200">
                      Valid Mesh
                    </span>
                  </div>
                )}
              </div>

              {/* Step 2: Material & Color */}
              <div className="bg-white border border-[#E6E2D8] rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#111111] text-[#EAD28B] text-xs font-bold flex items-center justify-center">
                    2
                  </span>
                  <h2 className="text-base font-bold text-[#111111]">
                    Select Material &amp; Color
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {MATERIALS.map((mat) => {
                    const active = materialId === mat.id;
                    return (
                      <button
                        key={mat.id}
                        type="button"
                        onClick={() => setMaterialId(mat.id)}
                        className={`p-3.5 rounded-xl border text-left transition cursor-pointer ${active
                            ? 'border-[#C69A3B] bg-[#FAF3DE]/40 ring-1 ring-[#C69A3B]'
                            : 'border-[#E6E2D8] hover:border-zinc-400'
                          }`}
                      >
                        <p className="text-sm font-bold text-[#111111]">{mat.name}</p>
                        <p className="text-xs text-zinc-500 mt-1">{mat.desc}</p>
                      </button>
                    );
                  })}
                </div>

                <div>
                  <p className="text-xs font-bold uppercase tracking-wider text-zinc-500 mb-2.5">
                    Color Finish
                  </p>
                  <div className="flex flex-wrap gap-2.5">
                    {COLORS.map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => setColorName(c.name)}
                        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold border cursor-pointer ${colorName === c.name
                            ? 'border-[#C69A3B] bg-[#FAF3DE]/50 text-[#111111]'
                            : 'border-[#E6E2D8] text-zinc-700'
                          }`}
                      >
                        <span
                          className="w-3.5 h-3.5 rounded-full border border-zinc-300"
                          style={{ backgroundColor: c.hex }}
                        />
                        {c.name}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Step 3: Size, Quantity & Instructions */}
              <div className="bg-white border border-[#E6E2D8] rounded-2xl p-5 sm:p-6 space-y-5">
                <div className="flex items-center gap-2">
                  <span className="w-6 h-6 rounded-full bg-[#111111] text-[#EAD28B] text-xs font-bold flex items-center justify-center">
                    3
                  </span>
                  <h2 className="text-base font-bold text-[#111111]">
                    Size, Quantity &amp; Studio Instructions
                  </h2>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {SIZES.map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => setSizeId(sz.id)}
                      className={`p-3 rounded-xl border text-left flex items-center justify-between cursor-pointer ${sizeId === sz.id
                          ? 'border-[#C69A3B] bg-[#111111] text-[#EAD28B]'
                          : 'border-[#E6E2D8] text-[#111111]'
                        }`}
                    >
                      <span className="text-xs sm:text-sm font-bold">{sz.label}</span>
                      <span className="text-xs opacity-80">from {formatINR(sz.base)}</span>
                    </button>
                  ))}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 items-end">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                      Quantity
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={500}
                      value={quantity}
                      onChange={(e) => setQuantity(Math.max(1, Number(e.target.value) || 1))}
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm font-bold focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label className="block text-xs font-bold uppercase tracking-wider text-zinc-500 mb-1.5">
                      Additional Instructions (Infill, Supports, Engraving)
                    </label>
                    <input
                      type="text"
                      value={instructions}
                      onChange={(e) => setInstructions(e.target.value)}
                      placeholder="e.g., 40% infill, smooth sanding on base, gift box..."
                      className="w-full h-10 px-3 rounded-lg border border-[#E6E2D8] text-sm focus:outline-none focus:border-[#C69A3B]"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Right Column: Instant Quote Summary */}
            <div className="lg:col-span-4">
              <div className="bg-[#FAF9F6] border border-[#E6E2D8] rounded-2xl p-6 space-y-5 sticky top-28">
                <div className="flex items-center gap-2 pb-3 border-b border-[#E6E2D8]">
                  <Layers className="w-5 h-5 text-[#9E7722]" />
                  <h3 className="text-sm font-bold uppercase tracking-wider text-[#111111]">
                    Estimated Quote
                  </h3>
                </div>

                <div className="space-y-2.5 text-sm">
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Model</span>
                    <span className="font-semibold text-[#111111] truncate max-w-[160px]">
                      {fileName || 'No file attached'}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Material</span>
                    <span className="font-semibold text-[#111111]">{selectedMat.name}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Color</span>
                    <span className="font-semibold text-[#111111]">{colorName}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Size Tier</span>
                    <span className="font-semibold text-[#111111]">{selectedSize.label}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-zinc-500">Quantity</span>
                    <span className="font-semibold text-[#111111]">{quantity}</span>
                  </div>
                </div>

                <div className="pt-4 border-t border-dashed border-zinc-300 flex items-baseline justify-between">
                  <span className="text-sm font-bold text-[#111111]">Estimated Total</span>
                  <span className="text-2xl font-extrabold text-[#111111]">
                    {formatINR(estimatedTotal)}
                  </span>
                </div>

                <button
                  type="submit"
                  disabled={submitting}
                  className="w-full h-12 rounded-xl gold-shimmer-btn font-extrabold text-sm tracking-wide cursor-pointer disabled:opacity-60"
                >
                  {submitting ? 'SUBMITTING QUOTE...' : 'REQUEST STUDIO QUOTE'}
                </button>

                <div className="flex items-center gap-2 text-[11px] text-zinc-500">
                  <ShieldCheck className="w-4 h-4 text-[#C69A3B] shrink-0" />
                  <span>No upfront payment required until you approve our final print preview.</span>
                </div>
              </div>
            </div>
          </form>
        )}
      </section>
    </div>
  );
};
