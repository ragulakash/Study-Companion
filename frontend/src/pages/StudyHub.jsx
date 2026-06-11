import React, { useState, useEffect } from 'react';
import { Layers, FileText, HelpCircle, Calendar, Sparkles, ChevronLeft, ChevronRight, CheckCircle2, XCircle, RotateCcw, Play } from 'lucide-react';
import confetti from 'canvas-confetti';

export default function StudyHub({ selectedDoc }) {
  const [activeSubTab, setActiveSubTab] = useState('notes');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // States for study content
  const [notes, setNotes] = useState(null);
  const [flashcards, setFlashcards] = useState([]);
  const [mcqs, setMcqs] = useState([]);
  const [studyPlan, setStudyPlan] = useState(null);

  // Active indices/states for interactive panels
  const [currentCardIdx, setCurrentCardIdx] = useState(0);
  const [isFlipped, setIsFlipped] = useState(false);
  
  const [currentMcqIdx, setCurrentMcqIdx] = useState(0);
  const [selectedOption, setSelectedOption] = useState(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [mcqScore, setMcqScore] = useState(0);
  const [quizFinished, setQuizFinished] = useState(false);

  useEffect(() => {
    // Reset data when document changes
    setNotes(null);
    setFlashcards([]);
    setMcqs([]);
    setStudyPlan(null);
    setCurrentCardIdx(0);
    setIsFlipped(false);
    setCurrentMcqIdx(0);
    setSelectedOption(null);
    setIsAnswered(false);
    setMcqScore(0);
    setQuizFinished(false);
    setError(null);
    
    // Automatically load notes if a doc is selected
    if (selectedDoc) {
      loadMaterial('notes');
    }
  }, [selectedDoc]);

  const loadMaterial = async (type) => {
    if (!selectedDoc) return;
    setLoading(true);
    setError(null);

    try {
      // First try to GET existing material
      const getResponse = await fetch(`http://localhost:8000/api/study-material/${type}/${selectedDoc.id}`);
      if (getResponse.ok) {
        const result = await getResponse.json();
        if (result.data) {
          saveToState(type, result.data);
          setLoading(false);
          return;
        }
      }

      // If not exists, request backend to generate it
      const formData = new FormData();
      formData.append("doc_id", selectedDoc.id);
      formData.append("material_type", type);

      const generateResponse = await fetch('http://localhost:8000/api/study-material/generate', {
        method: 'POST',
        body: formData
      });

      if (!generateResponse.ok) {
        throw new Error(`Failed to generate ${type}`);
      }

      const genResult = await generateResponse.json();
      saveToState(type, genResult.data);
    } catch (err) {
      console.error(err);
      setError(`Failed to retrieve or generate study tools. Ensure the backend is online and Gemini API is connected.`);
    } finally {
      setLoading(false);
    }
  };

  const saveToState = (type, data) => {
    if (type === 'notes') setNotes(data);
    if (type === 'flashcards') setFlashcards(data);
    if (type === 'mcqs') setMcqs(data);
    if (type === 'study_plan') setStudyPlan(data);
  };

  const handleSubTabChange = (tabId) => {
    setActiveSubTab(tabId);
    // Load material if not already present
    if (tabId === 'notes' && !notes) loadMaterial('notes');
    if (tabId === 'flashcards' && flashcards.length === 0) loadMaterial('flashcards');
    if (tabId === 'mcqs' && mcqs.length === 0) loadMaterial('mcqs');
    if (tabId === 'study_plan' && !studyPlan) loadMaterial('study_plan');
  };

  // --- Flashcards Logic ---
  const handleCardNext = () => {
    setIsFlipped(false);
    setTimeout(() => {
      setCurrentCardIdx(prev => (prev + 1) % flashcards.length);
    }, 150);
  };

  const handleCardPrev = () => {
    setIsFlipped(false);
    setTimeout(() => {
      setCurrentCardIdx(prev => (prev - 1 + flashcards.length) % flashcards.length);
    }, 150);
  };

  // --- MCQ Quiz Logic ---
  const handleOptionSelect = (optionIdx) => {
    if (isAnswered) return;
    setSelectedOption(optionIdx);
    setIsAnswered(true);
    
    const isCorrect = optionIdx === mcqs[currentMcqIdx].correct_option;
    if (isCorrect) {
      setMcqScore(prev => prev + 1);
    }
  };

  const handleMcqNext = () => {
    setSelectedOption(null);
    setIsAnswered(false);
    
    if (currentMcqIdx + 1 < mcqs.length) {
      setCurrentMcqIdx(prev => prev + 1);
    } else {
      setQuizFinished(true);
      // Confetti splash for completed test
      confetti({
        particleCount: 100,
        spread: 70,
        origin: { y: 0.6 }
      });
    }
  };

  const resetQuiz = () => {
    setCurrentMcqIdx(0);
    setSelectedOption(null);
    setIsAnswered(false);
    setMcqScore(0);
    setQuizFinished(false);
  };

  // --- Simple Markdown Parser for Notes ---
  const renderNotesMarkdown = (text) => {
    if (!text) return null;
    const lines = text.split('\n');
    return lines.map((line, idx) => {
      let content = line;
      if (content.startsWith('### ')) {
        return <h4 key={idx} className="text-base font-bold text-indigo-300 mt-4 mb-2">{content.substring(4)}</h4>;
      }
      if (content.startsWith('## ')) {
        return <h3 key={idx} className="text-lg font-bold text-indigo-400 mt-6 mb-3 border-b border-slate-900 pb-1">{content.substring(3)}</h3>;
      }
      if (content.startsWith('# ')) {
        return <h2 key={idx} className="text-2xl font-extrabold text-indigo-200 mt-8 mb-4">{content.substring(2)}</h2>;
      }
      if (content.startsWith('- ') || content.startsWith('* ')) {
        return (
          <ul key={idx} className="list-disc pl-5 my-1.5 text-slate-300">
            <li>{content.substring(2)}</li>
          </ul>
        );
      }
      if (content.trim() === '') {
        return <div key={idx} className="h-3" />;
      }
      return <p key={idx} className="leading-relaxed mb-2.5 text-slate-300">{content}</p>;
    });
  };

  const subTabs = [
    { id: 'notes', name: 'Revision Notes', icon: FileText },
    { id: 'flashcards', name: 'Flashcards', icon: Layers },
    { id: 'mcqs', name: 'MCQ Practice', icon: HelpCircle },
    { id: 'study_plan', name: 'Study Plan', icon: Calendar }
  ];

  if (!selectedDoc) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 glass-panel rounded-3xl text-center max-w-xl mx-auto space-y-4">
        <Layers className="w-12 h-12 text-indigo-400 animate-pulse" />
        <h3 className="font-bold text-xl text-slate-200">Unlock Study Hub</h3>
        <p className="text-sm text-slate-500 leading-relaxed">
          Please select a document from the active selector in the sidebar to activate revision note summaries, 3D flashcards, quiz practices, and custom timeline schedules.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Tab Header */}
      <div className="flex flex-col gap-1.5">
        <h2 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-slate-100 to-slate-400 bg-clip-text text-transparent flex items-center gap-2">
          Study Hub
        </h2>
        <p className="text-sm text-slate-400">
          Harness AI to test your knowledge, organize schedules, and read optimized revision summaries.
        </p>
      </div>

      {/* Sub tabs selectors */}
      <div className="flex flex-wrap gap-2 border-b border-slate-800 pb-3">
        {subTabs.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => handleSubTabChange(tab.id)}
              className={`flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-xl transition-all ${
                isActive 
                  ? 'bg-indigo-600 text-white shadow-md shadow-indigo-600/10' 
                  : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800/80 hover:border-slate-700'
              }`}
            >
              <Icon className="w-4 h-4" />
              {tab.name}
            </button>
          );
        })}
      </div>

      {/* Error Message */}
      {error && (
        <div className="flex items-center gap-3 p-4 rounded-xl border border-red-950 bg-red-950/20 text-red-400 text-sm">
          <XCircle className="w-5 h-5 flex-shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* Active Material Panel */}
      <div className="relative">
        {loading ? (
          <div className="glass-panel py-24 rounded-3xl flex flex-col items-center justify-center space-y-4">
            <div className="w-12 h-12 border-4 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
            <div className="text-center">
              <p className="font-semibold text-slate-200 animate-pulse">Running Gemini Engine...</p>
              <p className="text-xs text-slate-500 mt-1">Generating study assets (this may take up to 15 seconds)</p>
            </div>
          </div>
        ) : (
          <div className="animate-fade-in">
            
            {/* Notes Tab View */}
            {activeSubTab === 'notes' && notes && (
              <div className="glass-panel p-8 rounded-3xl max-h-[70vh] overflow-y-auto font-serif text-slate-300">
                <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-6">
                  <span className="font-sans text-[10px] uppercase font-bold text-indigo-400 tracking-widest bg-indigo-500/5 px-3 py-1 rounded-full border border-indigo-500/10">
                    Compiled Notes
                  </span>
                  <button 
                    onClick={() => loadMaterial('notes')}
                    className="font-sans flex items-center gap-1.5 text-xs text-slate-500 hover:text-indigo-400 transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Re-generate
                  </button>
                </div>
                <div>{renderNotesMarkdown(notes)}</div>
              </div>
            )}

            {/* Flashcards Tab View */}
            {activeSubTab === 'flashcards' && flashcards.length > 0 && (
              <div className="max-w-xl mx-auto flex flex-col items-center gap-6">
                
                {/* 3D Card Containment */}
                <div 
                  onClick={() => setIsFlipped(!isFlipped)}
                  className="w-full h-80 perspective-1000 cursor-pointer group"
                >
                  <div className={`relative w-full h-full duration-500 transform-style-3d ${isFlipped ? 'rotate-y-180' : ''}`}>
                    
                    {/* Front side */}
                    <div className="absolute inset-0 w-full h-full rounded-3xl glass-panel p-8 flex flex-col justify-between items-center text-center backface-hidden bg-slate-900/40 border-slate-800">
                      <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Question {currentCardIdx + 1} of {flashcards.length}</span>
                      <p className="text-lg font-bold text-slate-200 leading-relaxed px-4">
                        {flashcards[currentCardIdx].question}
                      </p>
                      <span className="text-[11px] text-indigo-400 font-medium bg-indigo-500/5 px-3 py-1 rounded-full animate-pulse">Click to Reveal Answer</span>
                    </div>

                    {/* Back side */}
                    <div className="absolute inset-0 w-full h-full rounded-3xl glass-panel p-8 flex flex-col justify-between items-center text-center backface-hidden rotate-y-180 bg-indigo-950/10 border-indigo-500/20">
                      <span className="text-[10px] uppercase font-bold text-indigo-400 tracking-wider">Answer Reference</span>
                      <p className="text-base text-slate-300 leading-relaxed px-4">
                        {flashcards[currentCardIdx].answer}
                      </p>
                      <span className="text-[11px] text-slate-500 font-medium">Click to Flip Back</span>
                    </div>

                  </div>
                </div>

                {/* Card navigation tools */}
                <div className="flex items-center gap-6">
                  <button 
                    onClick={handleCardPrev}
                    className="p-3 bg-slate-900 border border-slate-800 hover:border-slate-700 hover:text-indigo-400 rounded-2xl transition-colors"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <span className="text-sm font-semibold text-slate-400">
                    {currentCardIdx + 1} / {flashcards.length}
                  </span>
                  <button 
                    onClick={handleCardNext}
                    className="p-3 bg-slate-900 border border-slate-800 hover:border-slate-700 hover:text-indigo-400 rounded-2xl transition-colors"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                </div>
              </div>
            )}

            {/* MCQ Practice Tab View */}
            {activeSubTab === 'mcqs' && mcqs.length > 0 && (
              <div className="max-w-2xl mx-auto">
                {!quizFinished ? (
                  <div className="glass-panel p-8 rounded-3xl space-y-6">
                    {/* Quiz Head */}
                    <div className="flex items-center justify-between border-b border-slate-800/60 pb-3">
                      <span className="text-[10px] uppercase font-bold text-slate-500 tracking-wider">Question {currentMcqIdx + 1} of {mcqs.length}</span>
                      <span className="text-xs font-semibold text-indigo-400">Score: {mcqScore}</span>
                    </div>

                    {/* Question text */}
                    <h3 className="font-bold text-lg text-slate-200 leading-relaxed">
                      {mcqs[currentMcqIdx].question}
                    </h3>

                    {/* Options list */}
                    <div className="space-y-3">
                      {mcqs[currentMcqIdx].options.map((opt, oIdx) => {
                        const isCorrectOpt = oIdx === mcqs[currentMcqIdx].correct_option;
                        const isSelected = selectedOption === oIdx;
                        
                        let optStyle = "bg-slate-900 border-slate-800 hover:border-slate-700 text-slate-300";
                        
                        if (isAnswered) {
                          if (isCorrectOpt) {
                            optStyle = "bg-emerald-950/20 border-emerald-500/80 text-emerald-300 shadow-md shadow-emerald-500/5";
                          } else if (isSelected) {
                            optStyle = "bg-red-950/20 border-red-500/80 text-red-300 shadow-md shadow-red-500/5";
                          } else {
                            optStyle = "bg-slate-900/30 border-slate-800/40 text-slate-500 opacity-60";
                          }
                        }

                        return (
                          <button
                            key={oIdx}
                            onClick={() => handleOptionSelect(oIdx)}
                            disabled={isAnswered}
                            className={`flex items-center justify-between w-full p-4 rounded-xl border text-left text-sm font-medium transition-all ${optStyle}`}
                          >
                            <span>{opt}</span>
                            {isAnswered && isCorrectOpt && <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />}
                            {isAnswered && isSelected && !isCorrectOpt && <XCircle className="w-5 h-5 text-red-400 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>

                    {/* Answer Explanation */}
                    {isAnswered && (
                      <div className="p-4 rounded-xl border border-indigo-950 bg-indigo-950/10 text-xs text-slate-400 leading-relaxed animate-fade-in">
                        <span className="font-bold text-indigo-400 uppercase tracking-wider block mb-1">Explanation:</span>
                        {mcqs[currentMcqIdx].explanation}
                      </div>
                    )}

                    {/* Next Question Trigger */}
                    {isAnswered && (
                      <div className="flex justify-end">
                        <button
                          onClick={handleMcqNext}
                          className="bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm px-6 py-2.5 rounded-xl hover:shadow-lg hover:shadow-indigo-600/10 transition-all"
                        >
                          {currentMcqIdx + 1 < mcqs.length ? "Next Question" : "View Summary"}
                        </button>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="glass-panel p-8 rounded-3xl text-center space-y-6 max-w-md mx-auto">
                    <div className="w-16 h-16 rounded-2xl bg-emerald-500/10 border border-emerald-500/20 flex items-center justify-center text-emerald-400 mx-auto">
                      <CheckCircle2 className="w-8 h-8" />
                    </div>
                    <div className="space-y-2">
                      <h3 className="font-extrabold text-2xl text-slate-100">Test Completed!</h3>
                      <p className="text-slate-400 text-sm">Excellent job testing your comprehension on this document.</p>
                    </div>
                    
                    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl py-4 px-6 max-w-[200px] mx-auto">
                      <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Your Score</span>
                      <span className="text-4xl font-extrabold text-indigo-400">{mcqScore}</span>
                      <span className="text-sm font-semibold text-slate-500"> / {mcqs.length}</span>
                    </div>

                    <button
                      onClick={resetQuiz}
                      className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium text-sm py-3 rounded-xl transition-all"
                    >
                      <RotateCcw className="w-4 h-4" /> Restart Test
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Study Plan Tab View */}
            {activeSubTab === 'study_plan' && studyPlan && (
              <div className="max-w-2xl mx-auto glass-panel p-8 rounded-3xl">
                <h3 className="text-xl font-extrabold text-slate-200 border-b border-slate-800 pb-3 mb-6 flex items-center gap-2">
                  <Sparkles className="w-5 h-5 text-indigo-400" />
                  {studyPlan.title}
                </h3>

                {/* Timeline Grid */}
                <div className="relative border-l border-slate-800/80 pl-6 ml-4 space-y-8">
                  {studyPlan.timeline.map((block, idx) => (
                    <div key={idx} className="relative">
                      {/* Timeline dot */}
                      <div className="absolute -left-10 top-0.5 flex items-center justify-center w-8 h-8 rounded-full bg-slate-900 border border-indigo-500/50 shadow shadow-indigo-500/10">
                        <div className="w-2.5 h-2.5 rounded-full bg-indigo-400" />
                      </div>
                      
                      {/* Timeline Content */}
                      <div className="bg-slate-900/25 border border-slate-850 hover:border-indigo-500/10 p-5 rounded-2xl transition-all">
                        <h4 className="font-bold text-slate-200 text-sm">{block.title}</h4>
                        <p className="text-xs text-slate-400 leading-relaxed mt-2.5">{block.content}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

          </div>
        )}
      </div>
    </div>
  );
}
