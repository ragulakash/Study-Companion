import React, { useState, useRef } from 'react';
import { Briefcase, UserCheck, MessageSquare, Terminal, RefreshCw, Send, CheckCircle, AlertTriangle, Lightbulb, User, Settings, Layers } from 'lucide-react';

export default function PlacementPrep({ selectedDoc }) {
  const [activeSubTab, setActiveSubTab] = useState('resume');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);

  // --- Resume Matcher State ---
  const [resumeFile, setResumeFile] = useState(null);
  const [jdText, setJdText] = useState('');
  const [analysisResult, setAnalysisResult] = useState(null);
  const resumeInputRef = useRef(null);

  // --- Interview Prep State ---
  const [interviewHistory, setInterviewHistory] = useState([]);
  const [interviewInput, setInterviewInput] = useState('');
  const [isInterviewActive, setIsInterviewActive] = useState(false);

  // --- Project Explainer State ---
  const [projectText, setProjectText] = useState('');
  const [explainerLevel, setExplainerLevel] = useState('eli5');
  const [projectExplanation, setProjectExplanation] = useState('');

  // --- Resume Matcher Handlers ---
  const handleResumeChange = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      setResumeFile(e.target.files[0]);
    }
  };

  const handleAnalyzeResume = async () => {
    if (!resumeFile || !jdText.trim()) {
      alert("Please upload a resume file and paste a Job Description first.");
      return;
    }

    setLoading(true);
    setError(null);
    setAnalysisResult(null);

    const formData = new FormData();
    formData.append("resume_file", resumeFile);
    formData.append("jd_text", jdText);

    try {
      const response = await fetch('http://localhost:8000/api/placement/analyze-resume', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error("Resume analysis failed");
      }

      const data = await response.json();
      setAnalysisResult(data);
    } catch (err) {
      console.error(err);
      setError("Resume analysis failed. Check that the backend is running and Gemini API is connected.");
    } finally {
      setLoading(false);
    }
  };

  const resetResumeMatcher = () => {
    setResumeFile(null);
    setJdText('');
    setAnalysisResult(null);
    if (resumeInputRef.current) resumeInputRef.current.value = "";
  };

  // --- Interview Prep Handlers ---
  const startInterview = async () => {
    setIsInterviewActive(true);
    setLoading(true);
    setError(null);

    // Initial query to get the first question
    const history = [];
    const formData = new FormData();
    formData.append("chat_history_json", JSON.stringify(history));
    if (selectedDoc) {
      formData.append("doc_id", selectedDoc.id);
    }

    try {
      const response = await fetch('http://localhost:8000/api/placement/interview-prep', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error("Failed to start mock interview");
      }

      const data = await response.json();
      setInterviewHistory([{ role: 'assistant', content: data.reply }]);
    } catch (err) {
      console.error(err);
      setError("Failed to initialize interview simulator. Is backend running?");
      setIsInterviewActive(false);
    } finally {
      setLoading(false);
    }
  };

  const handleInterviewSend = async (e) => {
    e.preventDefault();
    if (!interviewInput.trim() || loading) return;

    const userText = interviewInput;
    setInterviewInput('');

    // Append user message to history
    const updatedHistory = [...interviewHistory, { role: 'user', content: userText }];
    setInterviewHistory(updatedHistory);
    setLoading(true);

    const formData = new FormData();
    formData.append("chat_history_json", JSON.stringify(updatedHistory));
    if (selectedDoc) {
      formData.append("doc_id", selectedDoc.id);
    }

    try {
      const response = await fetch('http://localhost:8000/api/placement/interview-prep', {
        method: 'POST',
        body: formData
      });

      if (!response.ok) {
        throw new Error("Failed to fetch response");
      }

      const data = await response.json();
      setInterviewHistory(prev => [...prev, { role: 'assistant', content: data.reply }]);
    } catch (err) {
      console.error(err);
      setInterviewHistory(prev => [...prev, { role: 'assistant', content: "⚠️ Error contacting interview bot. Check backend." }]);
    } finally {
      setLoading(false);
    }
  };

  const stopInterview = () => {
    setIsInterviewActive(false);
    setInterviewHistory([]);
  };

  // --- Project Explainer Handlers ---
  const handleExplainProject = async () => {
    if (!projectText.trim()) {
      alert("Please enter a project description.");
      return;
    }

    setLoading(true);
    setError(null);
    setProjectExplanation('');

    try {
      const response = await fetch('http://localhost:8000/api/placement/project-explainer', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          project_text: projectText,
          level: explainerLevel
        })
      });

      if (!response.ok) {
        throw new Error("Failed to explain project");
      }

      const data = await response.json();
      setProjectExplanation(data.explanation);
    } catch (err) {
      console.error(err);
      setError("Failed to explain project. Check backend connection.");
    } finally {
      setLoading(false);
    }
  };

  const renderExplainerMarkdown = (text) => {
    if (!text) return null;
    return text.split('\n').map((line, idx) => {
      if (line.startsWith('### ')) {
        return <h4 key={idx} className="text-base font-bold text-indigo-300 mt-4 mb-2">{line.substring(4)}</h4>;
      }
      if (line.startsWith('## ')) {
        return <h3 key={idx} className="text-lg font-bold text-indigo-400 mt-6 mb-3 border-b border-slate-900 pb-1">{line.substring(3)}</h3>;
      }
      if (line.startsWith('# ')) {
        return <h2 key={idx} className="text-xl font-extrabold text-indigo-200 mt-8 mb-4">{line.substring(2)}</h2>;
      }
      if (line.startsWith('- ') || line.startsWith('* ')) {
        return (
          <ul key={idx} className="list-disc pl-5 my-1.5 text-slate-300">
            <li>{line.substring(2)}</li>
          </ul>
        );
      }
      if (line.trim() === '') {
        return <div key={idx} className="h-3" />;
      }
      return <p key={idx} className="leading-relaxed mb-2.5 text-slate-300">{line}</p>;
    });
  };

  const subTabs = [
    { id: 'resume', name: 'Resume + JD Matcher', icon: UserCheck },
    { id: 'interview', name: 'Interview Prep', icon: Terminal },
    { id: 'project', name: 'Project Explainer', icon: Layers }
  ];

  return (
    <div className="space-y-8">
      {/* Tab Header */}
      <div className="flex flex-col gap-1.5">
        <h2 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-slate-100 to-slate-400 bg-clip-text text-transparent flex items-center gap-2">
          Placement Prep
        </h2>
        <p className="text-sm text-slate-400">
          Prepare for developer interviews, refine resumes, and practice mock Q&As tailored to your credentials.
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
              onClick={() => {
                setActiveSubTab(tab.id);
                setError(null);
              }}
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
          <AlertTriangle className="w-5 h-5 flex-shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {/* Loader */}
      {loading && activeSubTab !== 'interview' && (
        <div className="glass-panel py-20 rounded-3xl flex flex-col items-center justify-center space-y-4">
          <div className="w-12 h-12 border-4 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
          <p className="font-semibold text-slate-200 animate-pulse">Running AI analysis...</p>
        </div>
      )}

      {/* Tab Panels */}
      {!loading && activeSubTab === 'resume' && (
        <div className="space-y-6">
          {!analysisResult ? (
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Form Input */}
              <div className="glass-panel p-6 rounded-2xl space-y-5">
                <h3 className="font-bold text-base text-slate-200 flex items-center gap-2 border-b border-slate-800 pb-3">
                  <UserCheck className="w-5 h-5 text-indigo-400" />
                  Upload Credentials
                </h3>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Upload Resume (PDF/DOCX)</label>
                  <input
                    type="file"
                    ref={resumeInputRef}
                    onChange={handleResumeChange}
                    accept=".pdf,.docx,.doc"
                    className="w-full text-sm text-slate-400 file:mr-4 file:py-2.5 file:px-4 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-slate-900 file:text-indigo-400 file:cursor-pointer hover:file:bg-slate-800 bg-slate-950 border border-slate-800 rounded-xl px-3 py-1.5 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                  />
                  {resumeFile && <p className="text-[11px] text-emerald-400 font-medium">Selected: {resumeFile.name}</p>}
                </div>

                <div className="space-y-2">
                  <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Paste Job Description (JD)</label>
                  <textarea
                    rows={8}
                    value={jdText}
                    onChange={(e) => setJdText(e.target.value)}
                    placeholder="Paste the target job description requirements here..."
                    className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 focus:border-indigo-500 text-slate-300 text-sm px-4 py-3 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 font-sans leading-relaxed"
                  />
                </div>

                <button
                  onClick={handleAnalyzeResume}
                  className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-3 rounded-xl hover:shadow-lg hover:shadow-indigo-600/20 transition-all text-sm"
                >
                  Analyze Alignment Score
                </button>
              </div>

              {/* Description Panel */}
              <div className="glass-panel p-6 rounded-2xl flex flex-col justify-center space-y-4 text-center max-w-md mx-auto">
                <div className="w-12 h-12 rounded-full bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mx-auto">
                  <Briefcase className="w-6 h-6" />
                </div>
                <div className="space-y-2">
                  <h4 className="font-bold text-slate-200">How JD Matching works:</h4>
                  <p className="text-xs text-slate-400 leading-relaxed">
                    Our analyzer converts your resume doc, parses the content, and evaluates it against the keywords and experience metrics listed in your pasted Job Description. It highlights missing keywords, score matching, strengths, and recommendations.
                  </p>
                </div>
              </div>
            </div>
          ) : (
            /* Results Panel */
            <div className="space-y-6 animate-fade-in">
              <div className="flex justify-between items-center">
                <h3 className="font-bold text-lg text-slate-200">Analysis Results</h3>
                <button
                  onClick={resetResumeMatcher}
                  className="text-xs font-semibold text-indigo-400 hover:text-indigo-300 flex items-center gap-1.5"
                >
                  <RefreshCw className="w-3.5 h-3.5" /> Start Over
                </button>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Score Column */}
                <div className="glass-panel p-6 rounded-2xl flex flex-col items-center justify-center text-center space-y-4">
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">Alignment Score</span>
                  <div className="relative flex items-center justify-center w-36 h-36 rounded-full bg-slate-950 border-4 border-slate-900 shadow shadow-indigo-500/10">
                    {/* Circle SVG */}
                    <svg className="absolute w-32 h-32 transform -rotate-90">
                      <circle
                        cx="64"
                        cy="64"
                        r="52"
                        className="stroke-current text-slate-900"
                        strokeWidth="8"
                        fill="transparent"
                      />
                      <circle
                        cx="64"
                        cy="64"
                        r="52"
                        className="stroke-current text-indigo-500 transition-all duration-1000"
                        strokeWidth="8"
                        fill="transparent"
                        strokeDasharray={2 * Math.PI * 52}
                        strokeDashoffset={2 * Math.PI * 52 * (1 - analysisResult.score / 100)}
                      />
                    </svg>
                    <span className="text-3xl font-extrabold text-slate-200">{analysisResult.score}%</span>
                  </div>
                  <p className="text-xs text-slate-400 max-w-[200px] leading-relaxed">
                    Your credentials match {analysisResult.match_percentage}% of keywords and role configurations.
                  </p>
                </div>

                {/* Keywords Columns */}
                <div className="glass-panel p-6 rounded-2xl lg:col-span-2 space-y-4">
                  <div className="space-y-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Matching Keywords</span>
                    <div className="flex flex-wrap gap-1.5">
                      {analysisResult.matching_keywords.length === 0 ? (
                        <p className="text-xs text-slate-600">None detected</p>
                      ) : (
                        analysisResult.matching_keywords.map((kw, idx) => (
                          <span key={idx} className="text-xs bg-emerald-500/10 border border-emerald-500/20 text-emerald-400 px-2.5 py-1 rounded-lg">
                            {kw}
                          </span>
                        ))
                      )}
                    </div>
                  </div>

                  <div className="space-y-2 pt-2">
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest block">Missing Skills / Keywords</span>
                    <div className="flex flex-wrap gap-1.5">
                      {analysisResult.missing_keywords.length === 0 ? (
                        <p className="text-xs text-emerald-400">Perfect match! No keywords missing.</p>
                      ) : (
                        analysisResult.missing_keywords.map((kw, idx) => (
                          <span key={idx} className="text-xs bg-red-500/10 border border-red-500/20 text-red-400 px-2.5 py-1 rounded-lg">
                            {kw}
                          </span>
                        ))
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Bullet details */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="glass-panel p-5 rounded-2xl space-y-3">
                  <h4 className="font-bold text-xs uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                    <CheckCircle className="w-4 h-4 text-emerald-400" />
                    Strengths
                  </h4>
                  <ul className="space-y-2 text-xs text-slate-400 leading-relaxed">
                    {analysisResult.strengths.map((str, idx) => (
                      <li key={idx} className="list-disc pl-1 ml-4">{str}</li>
                    ))}
                  </ul>
                </div>

                <div className="glass-panel p-5 rounded-2xl space-y-3">
                  <h4 className="font-bold text-xs uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-red-400" />
                    Gaps identified
                  </h4>
                  <ul className="space-y-2 text-xs text-slate-400 leading-relaxed">
                    {analysisResult.gaps.map((gap, idx) => (
                      <li key={idx} className="list-disc pl-1 ml-4">{gap}</li>
                    ))}
                  </ul>
                </div>

                <div className="glass-panel p-5 rounded-2xl space-y-3">
                  <h4 className="font-bold text-xs uppercase text-slate-400 tracking-wider flex items-center gap-1.5">
                    <Lightbulb className="w-4 h-4 text-amber-400" />
                    Recommendations
                  </h4>
                  <ul className="space-y-2 text-xs text-slate-400 leading-relaxed">
                    {analysisResult.recommendations.map((rec, idx) => (
                      <li key={idx} className="list-disc pl-1 ml-4">{rec}</li>
                    ))}
                  </ul>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Interview Tab View */}
      {activeSubTab === 'interview' && (
        <div className="max-w-3xl mx-auto space-y-6">
          {!isInterviewActive ? (
            <div className="glass-panel p-8 rounded-3xl text-center space-y-6 max-w-md mx-auto">
              <div className="w-16 h-16 rounded-2xl bg-indigo-500/10 border border-indigo-500/20 flex items-center justify-center text-indigo-400 mx-auto">
                <Terminal className="w-8 h-8" />
              </div>
              <div className="space-y-2">
                <h3 className="font-extrabold text-2xl text-slate-100">Mock Interview Bot</h3>
                <p className="text-slate-400 text-sm">
                  {selectedDoc 
                    ? `Simulate a full technical interview based on "${selectedDoc.filename}".` 
                    : "Simulate a general full-stack developer interview."}
                </p>
              </div>

              <button
                onClick={startInterview}
                className="w-full flex items-center justify-center gap-2 bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-3 rounded-xl hover:shadow-lg hover:shadow-indigo-600/20 transition-all text-sm"
              >
                <Play className="w-4 h-4" /> Start Interview Simulation
              </button>
            </div>
          ) : (
            /* Simulator Panel */
            <div className="flex flex-col glass-panel rounded-2xl h-[55vh] min-h-[400px] border border-slate-800 overflow-hidden animate-fade-in">
              {/* Chat head */}
              <div className="px-5 py-4 border-b border-slate-800 bg-slate-900/30 flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div className="w-2.5 h-2.5 rounded-full bg-red-500 animate-pulse" />
                  <span className="text-xs font-bold text-slate-400 uppercase tracking-widest">Interactive Terminal</span>
                </div>
                <button
                  onClick={stopInterview}
                  className="text-xs text-red-400 hover:text-red-300 font-semibold"
                >
                  Quit Interview
                </button>
              </div>

              {/* Messages body */}
              <div className="flex-1 p-5 overflow-y-auto space-y-4">
                {interviewHistory.map((msg, index) => {
                  const isAI = msg.role === 'assistant';
                  return (
                    <div key={index} className={`flex gap-3.5 ${isAI ? 'justify-start' : 'justify-end'}`}>
                      {isAI && (
                        <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center text-white shrink-0 mt-0.5 font-bold text-xs">
                          AI
                        </div>
                      )}
                      <div className={`max-w-[80%] rounded-xl p-3.5 text-xs ${
                        isAI 
                          ? 'bg-slate-900 border border-slate-800/80 text-slate-300' 
                          : 'bg-indigo-600 text-white shadow shadow-indigo-600/10'
                      }`}>
                        <p className="leading-relaxed">{msg.content}</p>
                      </div>
                    </div>
                  );
                })}

                {/* AI typing state */}
                {loading && (
                  <div className="flex gap-3.5 justify-start">
                    <div className="w-7 h-7 rounded-lg bg-indigo-600 flex items-center justify-center text-white shrink-0 mt-0.5 animate-pulse" />
                    <div className="bg-slate-900 border border-slate-800 rounded-xl px-4 py-3 flex items-center gap-1.5 shrink-0">
                      <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                      <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                      <span className="w-1.5 h-1.5 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                    </div>
                  </div>
                )}
              </div>

              {/* Form inputs */}
              <div className="p-4 border-t border-slate-800 bg-slate-950">
                <form onSubmit={handleInterviewSend} className="flex gap-3">
                  <input
                    type="text"
                    value={interviewInput}
                    onChange={(e) => setInterviewInput(e.target.value)}
                    placeholder="Type your technical response here..."
                    className="flex-1 bg-slate-900 border border-slate-800 hover:border-slate-700 focus:border-indigo-500 text-slate-300 text-xs px-4 py-3 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-colors"
                    disabled={loading}
                  />
                  <button
                    type="submit"
                    className="bg-indigo-600 hover:bg-indigo-500 text-white p-3 rounded-xl transition-all disabled:bg-slate-800 disabled:text-slate-500 shrink-0"
                    disabled={loading || !interviewInput.trim()}
                  >
                    <Send className="w-3.5 h-3.5" />
                  </button>
                </form>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Project Explainer View */}
      {activeSubTab === 'project' && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 animate-fade-in">
          {/* Editor block */}
          <div className="glass-panel p-6 rounded-2xl space-y-4">
            <h3 className="font-bold text-base text-slate-200 border-b border-slate-800 pb-3">
              Explain Your Project
            </h3>
            
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider">Project description or text</label>
              <textarea
                rows={6}
                value={projectText}
                onChange={(e) => setProjectText(e.target.value)}
                placeholder="Write a brief overview of your project's technology stack, objective, and implementation..."
                className="w-full bg-slate-950 border border-slate-800 hover:border-slate-700 focus:border-indigo-500 text-slate-350 text-xs px-4 py-3 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 leading-relaxed"
              />
            </div>

            {/* Select level */}
            <div className="space-y-2">
              <label className="block text-xs font-semibold text-slate-400 uppercase tracking-wider block mb-1">Target Explanation Level</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'eli5', name: "ELI5", desc: "For Kids/Non-tech" },
                  { id: 'mid_level', name: "Mid Developer", desc: "For Dev peers" },
                  { id: 'architect', name: "Architect", desc: "Deep System Detail" }
                ].map((lvl) => (
                  <button
                    key={lvl.id}
                    onClick={() => setExplainerLevel(lvl.id)}
                    className={`flex flex-col items-center justify-center p-3 rounded-xl border text-center transition-all ${
                      explainerLevel === lvl.id
                        ? 'border-indigo-500 bg-indigo-500/10 text-slate-200'
                        : 'border-slate-800 hover:border-slate-700 bg-slate-950 text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <span className="text-xs font-bold">{lvl.name}</span>
                    <span className="text-[9px] opacity-60 mt-0.5">{lvl.desc}</span>
                  </button>
                ))}
              </div>
            </div>

            <button
              onClick={handleExplainProject}
              className="w-full bg-indigo-600 hover:bg-indigo-500 text-white font-medium py-3 rounded-xl transition-all text-xs"
            >
              Generate Level Explanation
            </button>
          </div>

          {/* Result Block */}
          <div className="glass-panel p-6 rounded-2xl flex flex-col min-h-[300px]">
            <span className="text-[10px] font-bold text-indigo-400 uppercase tracking-widest border-b border-slate-800 pb-2 block mb-4">
              AI Output Explanation
            </span>
            <div className="flex-1 overflow-y-auto font-serif text-slate-300 max-h-[40vh] pr-2">
              {projectExplanation ? (
                renderExplainerMarkdown(projectExplanation)
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center p-4">
                  <Layers className="w-8 h-8 text-slate-700 mb-2 animate-pulse" />
                  <p className="font-medium text-xs text-slate-400">Waiting for Project Input</p>
                  <p className="text-[10px] text-slate-600 mt-1">Select your technical level on the left side and press generate to read translations.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
