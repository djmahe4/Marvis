import React, { useState } from 'react';
import { HelpCircle, Check, X, Code, Play, Lightbulb, ChevronDown, ChevronUp } from 'lucide-react';
import { Badge, Button } from '../../../ui';

export type QuestionType = 'mcq' | 'coding';

export interface QuestionData {
  id: string;
  type: QuestionType;
  title: string;
  description: string;
  options?: string[]; // for MCQ
  correctAnswer?: number | string; // index or string
  starterCode?: string;
  testCases?: { input: string; expected: string }[];
  hints?: string[];
  explanation?: string;
}

interface QuestionBankWidgetProps {
  question?: QuestionData;
  problem?: QuestionData;
  onSubmitSolution?: (questionId: string, answer: any) => void;
  className?: string;
}

export const QuestionBankWidget: React.FC<QuestionBankWidgetProps> = ({
  question: propQuestion,
  problem,
  onSubmitSolution,
  className = '',
}) => {
  const question: QuestionData = propQuestion || problem || {
    id: 'q-sample',
    type: 'mcq',
    title: 'Quantum Phase Estimation',
    description: 'Which quantum gate is utilized to perform a change of basis before measurement in QPE?',
    options: ['Hadamard (H)', 'Pauli-X (NOT)', 'Phase Shift (S)', 'Toffoli (CCNOT)'],
    correctAnswer: 0,
    hints: ['Think of the gate that creates and undoes equal superposition.'],
    explanation: 'The Hadamard gate transforms between the computational {|0>, |1>} basis and the diagonal {|+>, |->} basis.',
  };
  // MCQ state
  const [selectedOption, setSelectedOption] = useState<number | null>(null);

  // Coding state
  const [code, setCode] = useState(question.starterCode || '');
  const [testResults, setTestResults] = useState<{ passed: boolean; output: string }[] | null>(null);
  const [isRunningTests, setIsRunningTests] = useState(false);

  // General state
  const [hintsRevealed, setHintsRevealed] = useState<number>(0);
  const [submitted, setSubmitted] = useState(false);
  const [showExplanation, setShowExplanation] = useState(false);

  // Handle MCQ submission
  const handleSubmitMCQ = () => {
    if (selectedOption === null) return;
    setSubmitted(true);
    const correct = selectedOption === question.correctAnswer;
    onSubmitSolution?.(question.id, { selectedOption, correct });
  };

  // Handle Code Runner
  const handleRunCode = () => {
    setIsRunningTests(true);
    setTimeout(() => {
      // Simulate test case execution
      const results = (question.testCases || [{ input: 'sample', expected: 'output' }]).map((tc) => {
        // mock logic
        const passed = code.trim().length > 10;
        return {
          passed,
          output: passed ? tc.expected : 'Execution failed: unexpected return or syntax error',
        };
      });
      setTestResults(results);
      const allPassed = results.every((r) => r.passed);
      setSubmitted(true);
      setIsRunningTests(false);
      onSubmitSolution?.(question.id, { code, passed: allPassed });
    }, 600);
  };

  const revealNextHint = () => {
    if (question.hints && hintsRevealed < question.hints.length) {
      setHintsRevealed((prev) => prev + 1);
    }
  };

  return (
    <div className={`glass-panel rounded-xl border border-cyan-500/20 p-4 bg-gray-900/70 ${className}`}>
      {/* Header */}
      <div className="flex items-center justify-between gap-2 pb-3 border-b border-white/5 mb-3">
        <div className="flex items-center gap-2">
          {question.type === 'mcq' ? (
            <HelpCircle className="w-4 h-4 text-cyan-400" />
          ) : (
            <Code className="w-4 h-4 text-amber-400" />
          )}
          <span className="text-sm font-semibold text-gray-200">{question.title}</span>
        </div>
        <Badge color={question.type === 'mcq' ? 'teal' : 'amber'}>
          {question.type === 'mcq' ? 'MCQ Challenge' : 'Coding Problem'}
        </Badge>
      </div>

      {/* Description */}
      <p className="text-xs text-gray-300 mb-4 whitespace-pre-wrap leading-relaxed">
        {question.description}
      </p>

      {/* MCQ Body */}
      {question.type === 'mcq' && question.options && (
        <div className="space-y-2 mb-4">
          {question.options.map((opt, idx) => {
            const isSelected = selectedOption === idx;
            const isAnswer = submitted && idx === question.correctAnswer;
            const isWrongChoice = submitted && isSelected && !isAnswer;

            let borderStyle = 'border-white/10 hover:border-cyan-500/40 bg-white/[0.02]';
            if (submitted) {
              if (isAnswer) borderStyle = 'border-emerald-500/60 bg-emerald-500/10 text-emerald-200';
              else if (isWrongChoice) borderStyle = 'border-rose-500/60 bg-rose-500/10 text-rose-200';
            } else if (isSelected) {
              borderStyle = 'border-cyan-500 bg-cyan-500/15 text-cyan-200';
            }

            return (
              <div
                key={idx}
                onClick={() => !submitted && setSelectedOption(idx)}
                className={`flex items-center justify-between p-3 rounded-lg border text-xs cursor-pointer transition-all ${borderStyle}`}
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center text-[10px] ${
                      isSelected
                        ? 'border-cyan-400 bg-cyan-500 text-black font-bold'
                        : 'border-gray-500 text-gray-400'
                    }`}
                  >
                    {String.fromCharCode(65 + idx)}
                  </div>
                  <span>{opt}</span>
                </div>
                {submitted && isAnswer && <Check className="w-4 h-4 text-emerald-400" />}
                {submitted && isWrongChoice && <X className="w-4 h-4 text-rose-400" />}
              </div>
            );
          })}

          {!submitted && (
            <div className="pt-2 flex justify-end">
              <Button
                variant="primary"
                onClick={handleSubmitMCQ}
                disabled={selectedOption === null}
              >
                Submit Answer
              </Button>
            </div>
          )}
        </div>
      )}

      {/* Coding Body */}
      {question.type === 'coding' && (
        <div className="space-y-3 mb-4">
          <div className="relative">
            <textarea
              value={code}
              onChange={(e) => setCode(e.target.value)}
              rows={7}
              placeholder="// Write your solution here..."
              className="w-full bg-black/60 border border-white/10 rounded-lg p-3 text-xs font-mono text-cyan-200 focus:outline-none focus:border-amber-500/50 resize-y"
            />
          </div>

          <div className="flex items-center justify-between">
            <Button
              variant="glass"
              onClick={handleRunCode}
              disabled={isRunningTests}
            >
              <Play className="w-3 h-3 text-amber-400" />
              <span>Run Tests</span>
            </Button>
          </div>

          {testResults && (
            <div className="space-y-1.5 p-3 bg-black/40 rounded-lg border border-white/5">
              <span className="text-[11px] font-semibold text-gray-300">Test Case Results:</span>
              {testResults.map((res, i) => (
                <div
                  key={i}
                  className={`text-xs flex items-center justify-between p-2 rounded ${
                    res.passed ? 'bg-emerald-500/10 text-emerald-300' : 'bg-rose-500/10 text-rose-300'
                  }`}
                >
                  <div className="flex items-center gap-1.5">
                    {res.passed ? <Check className="w-3.5 h-3.5" /> : <X className="w-3.5 h-3.5" />}
                    <span>Test #{i + 1}</span>
                  </div>
                  <span className="font-mono text-[11px] truncate max-w-xs">{res.output}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Hints & Explanations */}
      <div className="pt-2 border-t border-white/5 space-y-2">
        {question.hints && question.hints.length > 0 && (
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <button
                type="button"
                onClick={revealNextHint}
                disabled={hintsRevealed >= question.hints.length}
                className="text-xs text-amber-400 hover:text-amber-300 flex items-center gap-1 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                <Lightbulb className="w-3.5 h-3.5" />
                <span>
                  {hintsRevealed < question.hints.length
                    ? `Reveal Hint (${hintsRevealed}/${question.hints.length})`
                    : 'All hints revealed'}
                </span>
              </button>
            </div>

            {question.hints.slice(0, hintsRevealed).map((hint, idx) => (
              <div
                key={idx}
                className="text-xs bg-amber-500/10 border border-amber-500/20 text-amber-200 p-2.5 rounded"
              >
                <strong>Hint {idx + 1}:</strong> {hint}
              </div>
            ))}
          </div>
        )}

        {submitted && question.explanation && (
          <div className="mt-2">
            <button
              type="button"
              onClick={() => setShowExplanation((v) => !v)}
              className="text-xs text-purple-400 hover:text-purple-300 flex items-center gap-1"
            >
              {showExplanation ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
              <span>{showExplanation ? 'Hide Explanation' : 'View Detailed Explanation'}</span>
            </button>

            {showExplanation && (
              <div className="mt-2 text-xs bg-purple-500/10 border border-purple-500/20 text-purple-200 p-3 rounded leading-relaxed">
                {question.explanation}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
