import React, { useState, useRef, useEffect } from 'react';
import { Send, Sparkles, FileText, Check, Copy, AlertCircle, Info } from 'lucide-react';

export default function QAPanel({ documents, selectedDoc }) {
  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [suggestedQuestions, setSuggestedQuestions] = useState([]);
  const [activeCitationText, setActiveCitationText] = useState(null);
  
  const messagesEndRef = useRef(null);

  useEffect(() => {
    // Clear chat when document changes
    setMessages([]);
    setSuggestedQuestions(
      selectedDoc 
        ? [`Explain the main topic of ${selectedDoc.filename}`, "List 3 key takeaways", "What are the core definitions?"] 
        : []
    );
  }, [selectedDoc]);

  // Scroll to bottom of chat
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  const handleSend = async (textToSend) => {
    const text = textToSend || inputValue;
    if (!text.trim() || isLoading) return;

    setInputValue('');
    
    // 1. Add user message to state
    const newUserMsg = { role: 'user', content: text };
    setMessages(prev => [...prev, newUserMsg]);
    setIsLoading(true);
    setSuggestedQuestions([]);

    // 2. Format chat history for backend
    // Backend expects array of dicts with role and content
    const chatHistory = messages.map(m => ({
      role: m.role === 'user' ? 'user' : 'model',
      content: m.content
    }));

    try {
      const response = await fetch('http://localhost:8000/api/qa', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          document_id: selectedDoc ? selectedDoc.id : null,
          question: text,
          chat_history: chatHistory
        })
      });

      if (!response.ok) {
        throw new Error("Failed to get response from Gemini API");
      }

      const data = await response.json();
      
      // 3. Add model message and suggestions to state
      setMessages(prev => [...prev, {
        role: 'model',
        content: data.answer,
        citations: data.citations
      }]);
      setSuggestedQuestions(data.suggested_questions || []);

    } catch (error) {
      console.error(error);
      setMessages(prev => [...prev, {
        role: 'model',
        content: `⚠️ **Error:** ${error.message}. Please verify the backend is running and GEMINI_API_KEY is configured.`,
        citations: []
      }]);
    } finally {
      setIsLoading(false);
    }
  };

  const copyToClipboard = (text) => {
    navigator.clipboard.writeText(text);
    alert("Copied to clipboard!");
  };

  // Basic regex markdown parser to render bold, code, lists, and citations in React
  const renderMarkdown = (text) => {
    if (!text) return "";
    
    // Split into paragraphs/lines
    const lines = text.split('\n');
    return lines.map((line, idx) => {
      let content = line;
      
      // Check for headers
      if (content.startsWith('### ')) {
        return <h4 key={idx} className="text-base font-bold text-indigo-300 mt-3 mb-1.5">{parseInlineMarkdown(content.substring(4))}</h4>;
      }
      if (content.startsWith('## ')) {
        return <h3 key={idx} className="text-lg font-bold text-indigo-300 mt-4 mb-2">{parseInlineMarkdown(content.substring(3))}</h3>;
      }
      if (content.startsWith('# ')) {
        return <h2 key={idx} className="text-xl font-bold text-indigo-200 mt-4 mb-2">{parseInlineMarkdown(content.substring(2))}</h2>;
      }
      
      // Check for bullet lists
      if (content.startsWith('- ') || content.startsWith('* ')) {
        return (
          <ul key={idx} className="list-disc pl-5 my-1 text-slate-300">
            <li>{parseInlineMarkdown(content.substring(2))}</li>
          </ul>
        );
      }

      // Check for numbered lists
      if (/^\d+\.\s/.test(content)) {
        const match = content.match(/^(\d+)\.\s(.*)/);
        return (
          <ol key={idx} className="list-decimal pl-5 my-1 text-slate-300">
            <li value={parseInt(match[1])}>{parseInlineMarkdown(match[2])}</li>
          </ol>
        );
      }

      // Empty line
      if (content.trim() === '') {
        return <div key={idx} className="h-2" />;
      }

      // Standard paragraph
      return <p key={idx} className="leading-relaxed mb-1.5 text-slate-300">{parseInlineMarkdown(content)}</p>;
    });
  };

  const parseInlineMarkdown = (text) => {
    // Basic bold **text** parsing
    const parts = text.split(/(\*\*.*?\*\*|`.*?`)/g);
    return parts.map((part, index) => {
      if (part.startsWith('**') && part.endsWith('**')) {
        return <strong key={index} className="font-bold text-slate-100">{part.slice(2, -2)}</strong>;
      }
      if (part.startsWith('`') && part.endsWith('`')) {
        return <code key={index} className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-800 text-xs font-mono text-indigo-300">{part.slice(1, -1)}</code>;
      }
      return part;
    });
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] min-h-[500px]">
      {/* Active Header */}
      <div className="flex items-center justify-between border-b border-slate-800 pb-4 mb-4">
        <div>
          <h2 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-slate-100 to-slate-400 bg-clip-text text-transparent flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-indigo-400 animate-pulse" />
            Smart Q&A
          </h2>
          <p className="text-xs text-slate-400 mt-1">
            {selectedDoc 
              ? `Chatting with: ${selectedDoc.filename}` 
              : "Select a document from the sidebar to chat, or query across all files."}
          </p>
        </div>
      </div>

      {/* Main chat layout */}
      <div className="flex-1 flex flex-col md:flex-row gap-6 min-h-0">
        
        {/* Chat Panel */}
        <div className="flex-1 flex flex-col glass-panel rounded-2xl overflow-hidden border border-slate-800/80">
          
          {/* Messages display */}
          <div className="flex-1 p-6 overflow-y-auto space-y-6">
            {messages.length === 0 && (
              <div className="flex flex-col items-center justify-center h-full text-center max-w-md mx-auto space-y-4">
                <div className="w-12 h-12 rounded-xl bg-slate-950 flex items-center justify-center text-indigo-400 border border-slate-900">
                  <Sparkles className="w-6 h-6" />
                </div>
                <div className="space-y-1.5">
                  <h4 className="font-semibold text-slate-200">How can I help you today?</h4>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    Ask specific questions about formulas, definitions, algorithms, or summaries hidden in your documents.
                  </p>
                </div>
              </div>
            )}

            {messages.map((msg, index) => {
              const isAI = msg.role === 'model';
              return (
                <div key={index} className={`flex gap-4 ${isAI ? 'justify-start' : 'justify-end'}`}>
                  {/* AI Icon */}
                  {isAI && (
                    <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shrink-0 mt-0.5 shadow-md shadow-indigo-500/20">
                      <Sparkles className="w-4 h-4" />
                    </div>
                  )}

                  {/* Message Bubble */}
                  <div className={`max-w-[80%] rounded-2xl p-4 text-sm ${
                    isAI 
                      ? 'bg-slate-900/40 border border-slate-800/60 text-slate-300' 
                      : 'bg-indigo-600 text-white shadow-lg shadow-indigo-600/10'
                  }`}>
                    {isAI ? renderMarkdown(msg.content) : <p>{msg.content}</p>}

                    {/* Sources / Citations */}
                    {isAI && msg.citations && msg.citations.length > 0 && (
                      <div className="mt-4 pt-3 border-t border-slate-800/50 space-y-1.5">
                        <span className="text-[10px] uppercase font-bold text-indigo-400 tracking-wider flex items-center gap-1">
                          <FileText className="w-3 h-3" /> Sources ({msg.citations.length})
                        </span>
                        <div className="flex flex-wrap gap-2">
                          {msg.citations.map((cit, cIdx) => (
                            <button
                              key={cIdx}
                              onMouseEnter={() => setActiveCitationText(cit.text)}
                              onMouseLeave={() => setActiveCitationText(null)}
                              onClick={() => copyToClipboard(cit.text)}
                              className="text-left text-[11px] bg-slate-950 hover:bg-slate-900 border border-slate-800 hover:border-slate-700 text-slate-400 hover:text-slate-200 px-2.5 py-1 rounded-md max-w-[200px] truncate transition-colors flex items-center gap-1.5"
                            >
                              <span>[{cIdx + 1}]</span>
                              <span className="truncate">{cit.filename}</span>
                            </button>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              );
            })}

            {/* AI Loading State */}
            {isLoading && (
              <div className="flex gap-4 justify-start">
                <div className="w-8 h-8 rounded-lg bg-gradient-to-tr from-indigo-600 to-violet-500 flex items-center justify-center text-white shrink-0 mt-0.5 animate-pulse">
                  <Sparkles className="w-4 h-4" />
                </div>
                <div className="bg-slate-900/40 border border-slate-800/60 rounded-2xl p-4 max-w-[80%] flex items-center gap-2">
                  <span className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                  <span className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                  <span className="w-2 h-2 bg-indigo-500 rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Suggested Questions Grid */}
          {suggestedQuestions.length > 0 && (
            <div className="px-6 py-3 bg-slate-900/20 border-t border-slate-900/60">
              <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block mb-2">Suggested Prompts</span>
              <div className="flex flex-wrap gap-2">
                {suggestedQuestions.map((q, idx) => (
                  <button
                    key={idx}
                    onClick={() => handleSend(q)}
                    className="text-xs bg-slate-900 hover:bg-indigo-950/20 hover:text-indigo-300 border border-slate-800/80 hover:border-indigo-500/20 text-slate-400 px-3 py-1.5 rounded-xl transition-all"
                  >
                    {q}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Form Input Area */}
          <div className="p-4 bg-slate-950 border-t border-slate-800/80">
            <form 
              onSubmit={(e) => {
                e.preventDefault();
                handleSend();
              }}
              className="flex gap-3"
            >
              <input
                type="text"
                value={inputValue}
                onChange={(e) => setInputValue(e.target.value)}
                placeholder={selectedDoc ? `Ask about "${selectedDoc.filename}"...` : "Choose a document or ask general study queries..."}
                className="flex-1 bg-slate-900 border border-slate-800 hover:border-slate-700 focus:border-indigo-500 text-slate-200 text-sm px-4 py-3 rounded-xl focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-colors"
                disabled={isLoading}
              />
              <button
                type="submit"
                className="bg-indigo-600 hover:bg-indigo-500 text-white p-3 rounded-xl hover:shadow-lg hover:shadow-indigo-600/20 transition-all flex items-center justify-center shrink-0 disabled:bg-slate-800 disabled:text-slate-500 disabled:shadow-none"
                disabled={isLoading || !inputValue.trim()}
              >
                <Send className="w-4 h-4" />
              </button>
            </form>
          </div>

        </div>

        {/* Citations Preview Sidebar (NotebookLM style) */}
        <div className="w-full md:w-80 flex flex-col gap-4">
          <div className="glass-panel p-4 rounded-2xl flex-1 flex flex-col">
            <h3 className="font-bold text-xs uppercase text-slate-400 tracking-wider flex items-center gap-1.5 border-b border-slate-800 pb-2 mb-3">
              <Info className="w-3.5 h-3.5 text-indigo-400" />
              Citation Inspector
            </h3>
            
            <div className="flex-1 overflow-y-auto text-xs text-slate-500 leading-relaxed">
              {activeCitationText ? (
                <div className="bg-slate-900/60 border border-indigo-500/20 rounded-xl p-3.5 text-slate-300 font-serif animate-fade-in">
                  <span className="font-sans font-bold text-[10px] text-indigo-400 uppercase tracking-wider block mb-1">Snippet Match:</span>
                  "{activeCitationText}"
                </div>
              ) : (
                <div className="flex flex-col items-center justify-center h-full text-center p-4">
                  <FileText className="w-8 h-8 text-slate-700 mb-2" />
                  <p className="font-medium text-slate-400">No active citation hovered</p>
                  <p className="text-[10px] text-slate-600 mt-1">Hover over any source index at the bottom of the AI chat response to read the parsed markdown reference text block instantly.</p>
                </div>
              )}
            </div>
          </div>
        </div>

      </div>
    </div>
  );
}
