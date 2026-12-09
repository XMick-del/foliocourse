import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Pause,
  Play,
  RotateCcw,
  SkipForward,
  Sliders,
} from 'lucide-react';
import type {
  CaseLab,
  ComparisonMatrixLab,
  InteractiveLab,
  ParameterSandboxLab,
  ProcessFlowLab,
} from '../types/course';
import {
  classifyOutputStatus,
  evaluateFormula,
  sampleCurvePoints,
} from '../utils/formulaEngine';

interface InteractiveLabRendererProps {
  lab: InteractiveLab;
  onInteract?: () => void;
}

export const InteractiveLabRenderer: React.FC<InteractiveLabRendererProps> = ({
  lab,
  onInteract,
}) => {
  if (lab.kind === 'parameter_sandbox') {
    return <ParameterSandboxView lab={lab} onInteract={onInteract} />;
  }
  if (lab.kind === 'process_flow') {
    return <ProcessFlowView lab={lab} onInteract={onInteract} />;
  }
  if (lab.kind === 'comparison_matrix') {
    return <ComparisonMatrixView lab={lab} onInteract={onInteract} />;
  }
  return <CaseLabView lab={lab} onInteract={onInteract} />;
};

const ParameterSandboxView: React.FC<{
  lab: ParameterSandboxLab;
  onInteract?: () => void;
}> = ({ lab, onInteract }) => {
  const initialValues = useMemo(() => {
    const map: Record<string, number> = {};
    for (const p of lab.parameters) {
      map[p.id] = p.defaultValue;
    }
    return map;
  }, [lab]);

  const [values, setValues] = useState<Record<string, number>>(initialValues);

  useEffect(() => {
    setValues(initialValues);
  }, [initialValues]);

  const handleSliderChange = (id: string, val: number) => {
    setValues((prev) => ({ ...prev, [id]: val }));
    onInteract?.();
  };

  const handleReset = () => {
    setValues(initialValues);
    onInteract?.();
  };

  const computedOutputs = useMemo(() => {
    return lab.outputs.map((out) => {
      const value = evaluateFormula(out.formula, values);
      const status = classifyOutputStatus(value, out.normalRange);
      return { ...out, value, status };
    });
  }, [lab.outputs, values]);

  const curveGeometry = useMemo(() => {
    if (!lab.curveConfig) return null;
    const pts = sampleCurvePoints(lab.curveConfig, values, 40);
    const ys = pts.map((p) => p.y);
    const rawMinY = lab.curveConfig.yMin ?? Math.min(0, ...ys);
    const rawMaxY = lab.curveConfig.yMax ?? Math.max(...ys);
    const pad = Math.max(1, (rawMaxY - rawMinY) * 0.1);
    const minY = rawMinY;
    const maxY = rawMaxY === rawMinY ? rawMinY + 10 : rawMaxY + pad * 0.3;

    const w = 520;
    const h = 230;
    const padL = 52;
    const padR = 20;
    const padT = 18;
    const padB = 34;
    const plotW = w - padL - padR;
    const plotH = h - padT - padB;

    const toSvgX = (x: number) =>
      padL +
      ((x - lab.curveConfig!.xMin) /
        (lab.curveConfig!.xMax - lab.curveConfig!.xMin)) *
        plotW;

    const toSvgY = (y: number) =>
      padT + plotH - ((y - minY) / (maxY - minY)) * plotH;

    const pathData = pts
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toSvgX(pt.x).toFixed(1)} ${toSvgY(pt.y).toFixed(1)}`)
      .join(' ');

    const areaData = `${pathData} L ${toSvgX(pts[pts.length - 1].x).toFixed(1)} ${(padT + plotH).toFixed(1)} L ${toSvgX(pts[0].x).toFixed(1)} ${(padT + plotH).toFixed(1)} Z`;

    // Active marker if first parameter maps inside xMin..xMax
    const primaryParam = lab.parameters[0];
    let marker: { x: number; y: number; rawX: number; rawY: number } | null = null;
    if (
      primaryParam &&
      values[primaryParam.id] >= lab.curveConfig.xMin &&
      values[primaryParam.id] <= lab.curveConfig.xMax
    ) {
      const rx = values[primaryParam.id];
      const ry = evaluateFormula(lab.curveConfig.yFormula, {
        ...values,
        [lab.curveConfig.xVar]: rx,
      });
      marker = { x: toSvgX(rx), y: toSvgY(ry), rawX: rx, rawY: ry };
    }

    const zeroY = minY < 0 && maxY > 0 ? toSvgY(0) : null;

    return {
      w,
      h,
      padL,
      padR,
      padT,
      padB,
      plotW,
      plotH,
      minY,
      maxY,
      pathData,
      areaData,
      marker,
      zeroY,
    };
  }, [lab.curveConfig, lab.parameters, values]);

  return (
    <div
      data-testid="interactive-lab-parameter-sandbox"
      className="rounded-xl border border-slate-200 bg-white p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-blue-700">
            <Sliders className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Interactive Simulation Lab</span>
          </div>
          <h3 className="mt-1 font-display text-lg font-semibold text-slate-900">
            {lab.title}
          </h3>
          <p className="mt-1 text-sm text-slate-600">{lab.summary}</p>
        </div>
        <button
          type="button"
          onClick={handleReset}
          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Reset Defaults</span>
        </button>
      </div>

      {/* Live Output Readouts */}
      <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-3">
        {computedOutputs.map((out) => {
          const statusStyle =
            out.status === 'NOMINAL'
              ? 'text-emerald-700'
              : out.status === 'ELEVATED'
              ? 'text-amber-700'
              : 'text-rose-700';

          return (
            <div
              key={out.id}
              className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-600">
                  {out.label}
                </span>
                <span
                  className={`inline-flex items-center gap-1 font-mono text-[11px] font-semibold ${statusStyle}`}
                >
                  {out.status === 'NOMINAL' ? (
                    <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                  ) : (
                    <AlertTriangle className="h-3 w-3" aria-hidden="true" />
                  )}
                  <span>{out.status}</span>
                </span>
              </div>
              <div className="mt-2 font-mono text-2xl font-semibold text-slate-900 tabular-nums">
                {Math.abs(out.value) >= 100
                  ? out.value.toFixed(1)
                  : out.value.toFixed(2)}
                <span className="ml-1.5 text-xs font-normal text-slate-500">
                  {out.unit}
                </span>
              </div>
              {out.description && (
                <p className="mt-1 text-xs text-slate-500">{out.description}</p>
              )}
            </div>
          );
        })}
      </div>

      {/* Two-zone Stage + Control Deck */}
      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-12 items-start">
        {curveGeometry && lab.curveConfig && (
          <div className="lg:col-span-7 rounded-lg border border-slate-200 bg-slate-50/40 p-4">
            <div className="mb-2 flex items-center justify-between text-xs text-slate-500">
              <span className="font-medium text-slate-700">
                {lab.curveConfig.yLabel} vs. {lab.curveConfig.xLabel}
              </span>
              {curveGeometry.marker && (
                <span className="font-mono tabular-nums text-blue-700">
                  ({curveGeometry.marker.rawX.toFixed(1)},{' '}
                  {curveGeometry.marker.rawY.toFixed(1)})
                </span>
              )}
            </div>
            <svg
              viewBox={`0 0 ${curveGeometry.w} ${curveGeometry.h}`}
              className="w-full h-auto overflow-visible"
              role="img"
              aria-label={`Live plot of ${lab.curveConfig.yLabel} versus ${lab.curveConfig.xLabel}`}
            >
              {/* Grid lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                const y = curveGeometry.padT + curveGeometry.plotH * t;
                const val =
                  curveGeometry.maxY -
                  (curveGeometry.maxY - curveGeometry.minY) * t;
                return (
                  <g key={t}>
                    <line
                      x1={curveGeometry.padL}
                      y1={y}
                      x2={curveGeometry.w - curveGeometry.padR}
                      y2={y}
                      stroke="#e2e8f0"
                      strokeWidth="1"
                    />
                    <text
                      x={curveGeometry.padL - 8}
                      y={y + 3}
                      textAnchor="end"
                      className="fill-slate-400 font-mono text-[10px]"
                    >
                      {Math.round(val)}
                    </text>
                  </g>
                );
              })}

              {curveGeometry.zeroY !== null && (
                <line
                  x1={curveGeometry.padL}
                  y1={curveGeometry.zeroY}
                  x2={curveGeometry.w - curveGeometry.padR}
                  y2={curveGeometry.zeroY}
                  stroke="#94a3b8"
                  strokeDasharray="4 4"
                  strokeWidth="1"
                />
              )}

              {/* Axes */}
              <line
                x1={curveGeometry.padL}
                y1={curveGeometry.padT}
                x2={curveGeometry.padL}
                y2={curveGeometry.padT + curveGeometry.plotH}
                stroke="#cbd5e1"
                strokeWidth="1.5"
              />
              <line
                x1={curveGeometry.padL}
                y1={curveGeometry.padT + curveGeometry.plotH}
                x2={curveGeometry.w - curveGeometry.padR}
                y2={curveGeometry.padT + curveGeometry.plotH}
                stroke="#cbd5e1"
                strokeWidth="1.5"
              />

              {/* X Axis labels */}
              <text
                x={curveGeometry.padL}
                y={curveGeometry.h - 10}
                className="fill-slate-400 font-mono text-[10px]"
              >
                {lab.curveConfig.xMin}
              </text>
              <text
                x={curveGeometry.padL + curveGeometry.plotW / 2}
                y={curveGeometry.h - 10}
                textAnchor="middle"
                className="fill-slate-500 font-sans text-[11px] font-medium"
              >
                {lab.curveConfig.xLabel}
              </text>
              <text
                x={curveGeometry.w - curveGeometry.padR}
                y={curveGeometry.h - 10}
                textAnchor="end"
                className="fill-slate-400 font-mono text-[10px]"
              >
                {lab.curveConfig.xMax}
              </text>

              {/* Curve Fill & Stroke */}
              <path d={curveGeometry.areaData} fill="rgba(29, 78, 216, 0.08)" />
              <path
                d={curveGeometry.pathData}
                fill="none"
                stroke="#1d4ed8"
                strokeWidth="2.5"
                strokeLinecap="round"
              />

              {/* Operating Point Marker */}
              {curveGeometry.marker && (
                <g>
                  <line
                    x1={curveGeometry.marker.x}
                    y1={curveGeometry.padT}
                    x2={curveGeometry.marker.x}
                    y2={curveGeometry.padT + curveGeometry.plotH}
                    stroke="#0284c7"
                    strokeDasharray="3 3"
                    strokeWidth="1"
                  />
                  <circle
                    cx={curveGeometry.marker.x}
                    cy={curveGeometry.marker.y}
                    r="5.5"
                    fill="#1d4ed8"
                    stroke="#ffffff"
                    strokeWidth="2"
                  />
                </g>
              )}
            </svg>
          </div>
        )}

        {/* Parameter Sliders */}
        <div
          className={`${
            curveGeometry ? 'lg:col-span-5' : 'lg:col-span-12'
          } space-y-4`}
        >
          {lab.parameters.map((param) => {
            const currentVal = values[param.id] ?? param.defaultValue;
            return (
              <div
                key={param.id}
                className="rounded-lg border border-slate-200 bg-white p-3.5"
              >
                <div className="flex items-center justify-between gap-3">
                  <label
                    htmlFor={`slider-${param.id}`}
                    className="text-xs font-semibold text-slate-800"
                  >
                    {param.label}
                  </label>
                  <span className="font-mono text-xs font-semibold text-blue-700 tabular-nums">
                    {Number.isInteger(param.step)
                      ? currentVal
                      : currentVal.toFixed(2)}{' '}
                    {param.unit}
                  </span>
                </div>
                <input
                  id={`slider-${param.id}`}
                  type="range"
                  min={param.min}
                  max={param.max}
                  step={param.step}
                  value={currentVal}
                  onChange={(e) =>
                    handleSliderChange(param.id, Number(e.target.value))
                  }
                  className="folio-slider mt-3 w-full"
                />
                <div className="mt-1 flex justify-between font-mono text-[10px] text-slate-400 tabular-nums">
                  <span>
                    {param.min} {param.unit}
                  </span>
                  <span>
                    {param.max} {param.unit}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

const ProcessFlowView: React.FC<{
  lab: ProcessFlowLab;
  onInteract?: () => void;
}> = ({ lab, onInteract }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [simulateFault, setSimulateFault] = useState(false);

  useEffect(() => {
    setActiveIndex(0);
    setIsPlaying(false);
    setSimulateFault(false);
  }, [lab]);

  useEffect(() => {
    if (!isPlaying || lab.steps.length === 0) return;
    const timer = window.setInterval(() => {
      setActiveIndex((prev) => (prev + 1) % lab.steps.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [isPlaying, lab.steps.length]);

  const currentStep = lab.steps[activeIndex];
  if (!currentStep) return null;

  return (
    <div
      data-testid="interactive-lab-process-flow"
      className="rounded-xl border border-slate-200 bg-white p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <span className="text-xs font-medium text-blue-700">
            Interactive Process Sequence
          </span>
          <h3 className="mt-1 font-display text-lg font-semibold text-slate-900">
            {lab.title}
          </h3>
          <p className="mt-1 text-sm text-slate-600">{lab.summary}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setIsPlaying((p) => !p);
              onInteract?.();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg bg-blue-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {isPlaying ? (
              <>
                <Pause className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Pause</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Play Flow</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setIsPlaying(false);
              setActiveIndex((prev) => (prev + 1) % lab.steps.length);
              onInteract?.();
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <SkipForward className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Step Forward</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSimulateFault((f) => !f);
              onInteract?.();
            }}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              simulateFault
                ? 'border-amber-300 bg-amber-50 text-amber-900'
                : 'border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
            }`}
          >
            <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{simulateFault ? 'Clear Fault' : 'Inject Fault'}</span>
          </button>
        </div>
      </div>

      {/* Interactive Node Chain */}
      <div className="mt-5 grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-4">
        {lab.steps.map((step, idx) => {
          const isActive = idx === activeIndex;
          return (
            <button
              key={step.id}
              type="button"
              onClick={() => {
                setIsPlaying(false);
                setActiveIndex(idx);
                onInteract?.();
              }}
              className={`group relative rounded-lg border p-4 text-left transition-colors cursor-pointer ${
                isActive
                  ? simulateFault
                    ? 'border-amber-500 bg-amber-50/50'
                    : 'border-blue-600 bg-blue-50/50'
                  : 'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs text-slate-500">
                <span className="font-mono font-semibold tabular-nums">
                  0{idx + 1}
                </span>
                <span className="truncate">{step.role}</span>
              </div>
              <div className="mt-2 font-display text-sm font-semibold text-slate-900">
                {step.label}
              </div>
              <div className="mt-2 flex items-center gap-1 text-xs text-slate-500">
                <span className="truncate">{step.outputSignal}</span>
                {idx < lab.steps.length - 1 && (
                  <ArrowRight
                    className="h-3 w-3 shrink-0 text-slate-400"
                    aria-hidden="true"
                  />
                )}
              </div>
            </button>
          );
        })}
      </div>

      {/* Active Stage Inspection Panel */}
      <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50/60 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h4 className="font-display text-base font-semibold text-slate-900">
            Stage {activeIndex + 1}: {currentStep.label}
          </h4>
          <span
            className={`inline-flex items-center gap-1 font-mono text-xs font-semibold ${
              simulateFault ? 'text-amber-700' : 'text-emerald-700'
            }`}
          >
            {simulateFault ? (
              <>
                <AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" />
                <span>FAULT DISRUPTION</span>
              </>
            ) : (
              <>
                <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                <span>NOMINAL FLOW</span>
              </>
            )}
          </span>
        </div>

        <p className="mt-2 text-sm leading-relaxed text-slate-700">
          {simulateFault ? currentStep.faultImpact : currentStep.detail}
        </p>

        <div className="mt-4 grid grid-cols-1 gap-3 border-t border-slate-200 pt-4 sm:grid-cols-2">
          <div>
            <div className="text-xs font-medium text-slate-500">
              Stage Input
            </div>
            <div className="mt-0.5 text-sm font-medium text-slate-900">
              {currentStep.inputSignal}
            </div>
          </div>
          <div>
            <div className="text-xs font-medium text-slate-500">
              Stage Output
            </div>
            <div className="mt-0.5 text-sm font-medium text-slate-900">
              {currentStep.outputSignal}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

const ComparisonMatrixView: React.FC<{
  lab: ComparisonMatrixLab;
  onInteract?: () => void;
}> = ({ lab, onInteract }) => {
  const initialWeights = useMemo(() => {
    const w: Record<string, number> = {};
    for (const c of lab.criteria) w[c.id] = c.defaultWeight;
    return w;
  }, [lab]);

  const [weights, setWeights] = useState<Record<string, number>>(initialWeights);

  useEffect(() => {
    setWeights(initialWeights);
  }, [initialWeights]);

  const rankedOptions = useMemo(() => {
    const totalWeight =
      Object.values(weights).reduce((a, b) => a + b, 0) || 1;
    return [...lab.options]
      .map((opt) => {
        const weightedSum = lab.criteria.reduce(
          (sum, c) => sum + (opt.scores[c.id] ?? 0) * (weights[c.id] ?? 5),
          0
        );
        const normalized = (weightedSum / totalWeight) * 10; // 0-100
        return { ...opt, weightedScore: normalized };
      })
      .sort((a, b) => b.weightedScore - a.weightedScore);
  }, [lab, weights]);

  return (
    <div
      data-testid="interactive-lab-comparison-matrix"
      className="rounded-xl border border-slate-200 bg-white p-6"
    >
      <div className="border-b border-slate-100 pb-4">
        <span className="text-xs font-medium text-blue-700">
          Interactive Trade-Off Matrix
        </span>
        <h3 className="mt-1 font-display text-lg font-semibold text-slate-900">
          {lab.title}
        </h3>
        <p className="mt-1 text-sm text-slate-600">{lab.summary}</p>
      </div>

      <div className="mt-5 grid grid-cols-1 gap-6 lg:grid-cols-12">
        {/* Priority Weight Sliders */}
        <div className="lg:col-span-5 space-y-3.5">
          <div className="text-xs font-semibold text-slate-700">
            Adjust Priority Weights
          </div>
          {lab.criteria.map((c) => (
            <div
              key={c.id}
              className="rounded-lg border border-slate-200 bg-slate-50/60 p-3.5"
            >
              <div className="flex items-center justify-between text-xs">
                <label
                  htmlFor={`weight-${c.id}`}
                  className="font-semibold text-slate-800"
                >
                  {c.label}
                </label>
                <span className="font-mono font-semibold text-blue-700 tabular-nums">
                  {weights[c.id] ?? c.defaultWeight} / 10
                </span>
              </div>
              <input
                id={`weight-${c.id}`}
                type="range"
                min={1}
                max={10}
                step={1}
                value={weights[c.id] ?? c.defaultWeight}
                onChange={(e) => {
                  setWeights((prev) => ({
                    ...prev,
                    [c.id]: Number(e.target.value),
                  }));
                  onInteract?.();
                }}
                className="folio-slider mt-2.5 w-full"
              />
            </div>
          ))}
        </div>

        {/* Ranked Comparison Cards */}
        <div className="lg:col-span-7 space-y-3">
          {rankedOptions.map((opt, idx) => (
            <div
              key={opt.id}
              className={`rounded-lg border p-4 transition-colors ${
                idx === 0
                  ? 'border-blue-600 bg-blue-50/40'
                  : 'border-slate-200 bg-white'
              }`}
            >
              <div className="flex items-center justify-between gap-4">
                <div>
                  <span className="text-xs font-medium text-slate-500">
                    Rank #{idx + 1}
                    {idx === 0 ? ' · Best Fit' : ''}
                  </span>
                  <h4 className="font-display text-base font-semibold text-slate-900">
                    {opt.name}
                  </h4>
                </div>
                <div className="text-right font-mono text-xl font-semibold text-slate-900 tabular-nums">
                  {opt.weightedScore.toFixed(0)}
                  <span className="text-xs font-normal text-slate-500">
                    /100
                  </span>
                </div>
              </div>
              <p className="mt-1 text-xs text-slate-600">{opt.summary}</p>
              <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all duration-200 ${
                    idx === 0 ? 'bg-blue-700' : 'bg-slate-400'
                  }`}
                  style={{ width: `${Math.min(100, opt.weightedScore)}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};

const CaseLabView: React.FC<{
  lab: CaseLab;
  onInteract?: () => void;
}> = ({ lab, onInteract }) => {
  const [stageIdx, setStageIdx] = useState(0);
  const [selectedChoice, setSelectedChoice] = useState<number | null>(null);

  useEffect(() => {
    setStageIdx(0);
    setSelectedChoice(null);
  }, [lab]);

  const stage = lab.stages[stageIdx];
  if (!stage) return null;

  const isAnswered = selectedChoice !== null;
  const isCorrect = selectedChoice === stage.correctIndex;

  return (
    <div
      data-testid="interactive-lab-case-lab"
      className="rounded-xl border border-slate-200 bg-white p-6"
    >
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-100 pb-4">
        <div>
          <span className="text-xs font-medium text-blue-700">
            Interactive Case Lab · Stage {stageIdx + 1} of {lab.stages.length}
          </span>
          <h3 className="mt-1 font-display text-lg font-semibold text-slate-900">
            {lab.title}
          </h3>
          <p className="mt-1 text-sm text-slate-600">{lab.summary}</p>
        </div>
      </div>

      <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50/70 p-4">
        <div className="text-xs font-semibold text-slate-500">Scenario</div>
        <p className="mt-1 text-sm font-medium text-slate-900">
          {stage.prompt}
        </p>
        <p className="mt-2 font-mono text-xs text-slate-600">
          Hint: {stage.clue}
        </p>
      </div>

      <div className="mt-5">
        <div className="text-sm font-semibold text-slate-900">
          {stage.predictionQuestion}
        </div>
        <div className="mt-3 space-y-2.5">
          {stage.choices.map((choice, idx) => {
            let style =
              'border-slate-200 bg-white hover:border-slate-300 hover:bg-slate-50 text-slate-800';
            if (isAnswered) {
              if (idx === stage.correctIndex) {
                style = 'border-emerald-500 bg-emerald-50 text-emerald-950';
              } else if (idx === selectedChoice) {
                style = 'border-rose-400 bg-rose-50 text-rose-950';
              } else {
                style = 'border-slate-200 bg-slate-50/50 text-slate-400';
              }
            }
            return (
              <button
                key={idx}
                type="button"
                disabled={isAnswered}
                onClick={() => {
                  setSelectedChoice(idx);
                  onInteract?.();
                }}
                className={`w-full rounded-lg border px-4 py-3 text-left text-sm transition-colors cursor-pointer disabled:cursor-default ${style}`}
              >
                {choice}
              </button>
            );
          })}
        </div>
      </div>

      {isAnswered && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <div
            className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
              isCorrect ? 'text-emerald-700' : 'text-rose-700'
            }`}
          >
            {isCorrect ? (
              <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
            ) : (
              <AlertTriangle className="h-4 w-4" aria-hidden="true" />
            )}
            <span>{isCorrect ? 'Accurate Prediction' : 'Revisit Analysis'}</span>
          </div>
          <p className="mt-1.5 text-sm text-slate-700">{stage.resolution}</p>
          <div className="mt-3 flex justify-end">
            {stageIdx < lab.stages.length - 1 ? (
              <button
                type="button"
                onClick={() => {
                  setStageIdx((i) => i + 1);
                  setSelectedChoice(null);
                }}
                className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors cursor-pointer"
              >
                Next Stage
              </button>
            ) : (
              <button
                type="button"
                onClick={() => {
                  setStageIdx(0);
                  setSelectedChoice(null);
                }}
                className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
              >
                Restart Case
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
