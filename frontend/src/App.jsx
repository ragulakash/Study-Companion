import React, { useState, useEffect } from 'react';
import { 
  BookOpen, 
  MessageSquare, 
  Layers, 
  Briefcase, 
  GitFork, 
  Settings,
  HelpCircle,
  FileText,
  Menu,
  X
} from 'lucide-react';
import Dashboard from './pages/Dashboard';
import QAPanel from './pages/QAPanel';
import StudyHub from './pages/StudyHub';
import PlacementPrep from './pages/PlacementPrep';
import GraphVisualizer from './pages/GraphVisualizer';

export default function App() {
  const [activeTab, setActiveTab] = useState('dashboard');
  const [documents, setDocuments] = useState([]);
  const [selectedDoc, setSelectedDoc] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(true);

  // Fetch documents from backend on load
  const fetchDocuments = async () => {
    try {
      const response = await fetch('http://localhost:8000/api/documents');
      if (response.ok) {
        const data = await response.json();
        setDocuments(data);
        // Automatically select the first document if none selected
        if (data.length > 0 && !selectedDoc) {
          setSelectedDoc(data[0]);
        }
      }
    } catch (error) {
      console.error("Failed to fetch documents:", error);
    }
  };

  useEffect(() => {
    fetchDocuments();
  }, []);

  // Sync selected document when document list changes (e.g. deletion)
  useEffect(() => {
    if (selectedDoc && !documents.some(d => d.id === selectedDoc.id)) {
      setSelectedDoc(documents.length > 0 ? documents[0] : null);
    }
  }, [documents]);

  const tabs = [
    { id: 'dashboard', name: 'Document Hub', icon: BookOpen, component: Dashboard },
    { id: 'qa', name: 'Smart Q&A', icon: MessageSquare, component: QAPanel },
    { id: 'study', name: 'Study Hub', icon: Layers, component: StudyHub },
    { id: 'placement', name: 'Placement Prep', icon: Briefcase, component: PlacementPrep },
    { id: 'graph', name: 'Concept Graph', icon: GitFork, component: GraphVisualizer }
  ];

  const handleDocChange = (docId) => {
    const doc = documents.find(d => d.id === parseInt(docId));
    setSelectedDoc(doc || null);
  };

  return (
    <div className="flex min-h-screen bg-slate-950 text-slate-100 overflow-x-hidden">
      {/* Background Decorative Glows */}
      <div className="absolute top-[-10%] left-[-10%] w-[500px] h-[500px] bg-indigo-900/10 rounded-full blur-[120px] pointer-events-none" />
      <div className="absolute bottom-[-10%] right-[-10%] w-[500px] h-[500px] bg-emerald-900/10 rounded-full blur-[120px] pointer-events-none" />

      {/* Sidebar Navigation */}
      <aside className={`fixed top-0 bottom-0 left-0 z-40 flex flex-col w-72 glass-panel border-r border-slate-800 transition-transform duration-300 md:translate-x-0 ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}>
        {/* Logo Section */}
        <div className="flex items-center gap-3 px-6 py-6 border-b border-slate-800/80">
          <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-tr from-indigo-600 to-violet-500 shadow-lg shadow-indigo-500/25">
            <BookOpen className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="font-bold text-lg leading-tight bg-gradient-to-r from-indigo-200 via-slate-100 to-emerald-200 bg-clip-text text-transparent">
              Study Companion
            </h1>
            <span className="text-xs text-slate-500 font-medium">NotebookLM + Gemini</span>
          </div>
        </div>

        {/* Global Document Selector */}
        <div className="px-4 py-4 border-b border-slate-800/60">
          <label className="block text-xs font-semibold text-slate-400 mb-1.5 uppercase tracking-wider">Active Document</label>
          <div className="relative">
            <select
              value={selectedDoc ? selectedDoc.id : ""}
              onChange={(e) => handleDocChange(e.target.value)}
              className="w-full pl-9 pr-8 py-2 text-sm bg-slate-900/80 hover:bg-slate-900 border border-slate-800 hover:border-indigo-500/50 rounded-lg text-slate-200 cursor-pointer focus:outline-none focus:ring-1 focus:ring-indigo-500 transition-colors"
            >
              {documents.length === 0 ? (
                <option value="">No files uploaded</option>
              ) : (
                documents.map((doc) => (
                  <option key={doc.id} value={doc.id}>
                    {doc.filename}
                  </option>
                ))
              )}
            </select>
            <div className="absolute left-3 top-2.5 text-slate-400">
              <FileText className="w-4 h-4" />
            </div>
          </div>
        </div>

        {/* Navigation Items */}
        <nav className="flex-1 px-3 py-4 space-y-1">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => {
                  setActiveTab(tab.id);
                  if (window.innerWidth < 768) setIsSidebarOpen(false);
                }}
                className={`flex items-center gap-3 w-full px-4 py-3 text-sm font-medium rounded-xl transition-all duration-200 group ${
                  isActive 
                    ? 'bg-gradient-to-r from-indigo-600/20 to-violet-600/10 text-indigo-200 border-l-4 border-indigo-500 shadow-inner' 
                    : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
                }`}
              >
                <Icon className={`w-4 h-4 transition-colors ${isActive ? 'text-indigo-400' : 'text-slate-400 group-hover:text-slate-200'}`} />
                {tab.name}
              </button>
            );
          })}
        </nav>

        {/* User Info Footprint */}
        <div className="px-6 py-4 border-t border-slate-800/80 bg-slate-900/20 text-center">
          <p className="text-xs text-slate-500 font-medium">Prepared for Portfolio</p>
          <p className="text-[10px] text-indigo-400/80 font-mono mt-0.5">Offline LLM Supported</p>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 md:pl-72 flex flex-col min-h-screen">
        {/* Mobile Header */}
        <header className="flex items-center justify-between px-6 py-4 md:hidden border-b border-slate-800/80 bg-slate-950/80 backdrop-blur-md sticky top-0 z-30">
          <button 
            onClick={() => setIsSidebarOpen(!isSidebarOpen)}
            className="p-1.5 rounded-lg border border-slate-800 bg-slate-900 text-slate-300 hover:text-white"
          >
            {isSidebarOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
          <h1 className="font-bold text-base bg-gradient-to-r from-indigo-200 to-emerald-200 bg-clip-text text-transparent">
            AI Study Companion
          </h1>
          <div className="w-8 h-8 rounded-full bg-slate-800 flex items-center justify-center">
            <BookOpen className="w-4 h-4 text-indigo-400" />
          </div>
        </header>

        {/* View Wrapper */}
        <main className="flex-1 p-6 md:p-8 overflow-y-auto">
          {tabs.map((tab) => {
            if (activeTab !== tab.id) return null;
            const Component = tab.component;
            return (
              <div key={tab.id} className="animate-fade-in">
                <Component 
                  documents={documents} 
                  selectedDoc={selectedDoc} 
                  setSelectedDoc={setSelectedDoc}
                  refreshDocs={fetchDocuments} 
                />
              </div>
            );
          })}
        </main>
      </div>
    </div>
  );
}
