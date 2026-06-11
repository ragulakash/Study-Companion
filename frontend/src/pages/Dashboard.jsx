import React, { useState, useRef } from 'react';
import { UploadCloud, FileText, Trash2, Eye, Calendar, HardDrive, CheckCircle2, AlertCircle } from 'lucide-react';

export default function Dashboard({ documents, selectedDoc, setSelectedDoc, refreshDocs }) {
  const [isDragging, setIsDragging] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState(null);
  const fileInputRef = useRef(null);

  const handleDragOver = (e) => {
    e.preventDefault();
    setIsDragging(true);
  };

  const handleDragLeave = () => {
    setIsDragging(false);
  };

  const handleDrop = (e) => {
    e.preventDefault();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      uploadFile(e.dataTransfer.files[0]);
    }
  };

  const handleFileSelect = (e) => {
    if (e.target.files && e.target.files.length > 0) {
      uploadFile(e.target.files[0]);
    }
  };

  const uploadFile = async (file) => {
    // Validate file size (20MB cap)
    const maxSize = 20 * 1024 * 1024;
    if (file.size > maxSize) {
      setUploadError("File exceeds 20MB limit. Please upload a smaller file.");
      return;
    }

    setIsUploading(true);
    setUploadError(null);

    const formData = new FormData();
    formData.append("file", file);

    try {
      const response = await fetch('http://localhost:8000/api/documents/upload', {
        method: 'POST',
        body: formData,
      });

      if (!response.ok) {
        const errorData = await response.json();
        throw new Error(errorData.detail || "Upload failed");
      }

      const newDoc = await response.json();
      await refreshDocs();
      setSelectedDoc(newDoc);
    } catch (err) {
      setUploadError(err.message || "Failed to connect to server. Ensure FastAPI backend is running.");
      console.error(err);
    } finally {
      setIsUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleDelete = async (docId, e) => {
    e.stopPropagation();
    if (!confirm("Are you sure you want to delete this document? This will remove its vectors and generated studies.")) return;

    try {
      const response = await fetch(`http://localhost:8000/api/documents/${docId}`, {
        method: 'DELETE',
      });
      if (response.ok) {
        refreshDocs();
      } else {
        const errorData = await response.json();
        alert(errorData.detail || "Failed to delete document");
      }
    } catch (err) {
      console.error("Delete error:", err);
      alert("Failed to delete document.");
    }
  };

  // Helper to format file size
  const formatBytes = (bytes) => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  // Helper to format date
  const formatDate = (dateStr) => {
    return new Date(dateStr).toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit'
    });
  };

  return (
    <div className="space-y-8">
      {/* Page Header */}
      <div className="flex flex-col gap-1.5">
        <h2 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-slate-100 to-slate-400 bg-clip-text text-transparent">
          Document Hub
        </h2>
        <p className="text-slate-400 max-w-2xl text-sm leading-relaxed">
          Upload research articles, slides, syllabus PDFs, or job descriptions. MarkItDown converts them to Markdown, chunking text for semantic vector recall.
        </p>
      </div>

      {/* Upload Drag & Drop Area */}
      <div 
        onDragOver={handleDragOver}
        onDragLeave={handleDragLeave}
        onDrop={handleDrop}
        onClick={() => fileInputRef.current.click()}
        className={`relative flex flex-col items-center justify-center py-12 px-6 border-2 border-dashed rounded-2xl cursor-pointer transition-all duration-300 ${
          isDragging 
            ? 'border-indigo-500 bg-indigo-500/10 shadow-lg shadow-indigo-500/10 scale-[1.01]' 
            : 'border-slate-800 bg-slate-900/40 hover:bg-slate-900/60 hover:border-slate-700'
        }`}
      >
        <input 
          type="file" 
          ref={fileInputRef}
          onChange={handleFileSelect}
          accept=".pdf,.docx,.doc,.pptx,.ppt,.xlsx,.xls,.html,.txt,.md"
          className="hidden"
        />

        <div className="flex flex-col items-center text-center space-y-4">
          <div className={`p-4 rounded-full bg-slate-800/80 text-indigo-400 transition-transform ${isDragging ? 'scale-110' : ''}`}>
            <UploadCloud className="w-10 h-10" />
          </div>
          <div>
            <p className="font-semibold text-base text-slate-200">
              Drag & Drop your document here or <span className="text-indigo-400 hover:text-indigo-300">browse</span>
            </p>
            <p className="text-xs text-slate-500 mt-1.5">
              Supports PDF, DOCX, PPTX, XLSX, TXT, MD up to 20MB
            </p>
          </div>
        </div>

        {/* Upload Overlay States */}
        {isUploading && (
          <div className="absolute inset-0 bg-slate-950/85 backdrop-blur-sm rounded-2xl flex flex-col items-center justify-center space-y-3 z-10">
            <div className="w-12 h-12 border-4 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
            <p className="font-medium text-sm text-slate-300 animate-pulse">Converting & indexing document with MarkItDown...</p>
          </div>
        )}
      </div>

      {/* Error Message */}
      {uploadError && (
        <div className="flex items-center gap-3 p-4 rounded-xl border border-red-950 bg-red-950/20 text-red-400 text-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p>{uploadError}</p>
        </div>
      )}

      {/* Document Library Section */}
      <div className="space-y-4">
        <div className="flex items-center justify-between border-b border-slate-900 pb-2">
          <h3 className="font-bold text-lg text-slate-300 flex items-center gap-2">
            <HardDrive className="w-4 h-4 text-emerald-400" />
            Document Library ({documents.length})
          </h3>
        </div>

        {documents.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-16 px-4 glass-panel rounded-2xl text-center space-y-3">
            <FileText className="w-12 h-12 text-slate-700" />
            <div className="space-y-1">
              <p className="font-medium text-slate-400">Library is empty</p>
              <p className="text-xs text-slate-600">Upload your first document above to kickstart your study helper.</p>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {documents.map((doc) => {
              const isSelected = selectedDoc && selectedDoc.id === doc.id;
              // Extract extension
              const ext = doc.filename.split('.').pop().toUpperCase();
              return (
                <div 
                  key={doc.id}
                  onClick={() => setSelectedDoc(doc)}
                  className={`flex flex-col justify-between p-5 rounded-2xl cursor-pointer glass-panel glass-panel-hover transition-all duration-200 ${
                    isSelected ? 'ring-2 ring-indigo-500 border-transparent bg-indigo-950/10' : ''
                  }`}
                >
                  <div className="flex items-start gap-4">
                    <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-slate-900 border border-slate-800 text-indigo-400 shrink-0 font-bold text-xs">
                      {ext}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h4 className="font-semibold text-slate-200 text-sm truncate hover:text-indigo-400 transition-colors" title={doc.filename}>
                        {doc.filename}
                      </h4>
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs text-slate-500">
                        <span className="flex items-center gap-1">
                          <Calendar className="w-3.5 h-3.5" />
                          {formatDate(doc.created_at)}
                        </span>
                        <span className="flex items-center gap-1">
                          <HardDrive className="w-3.5 h-3.5" />
                          Uploaded ID: {doc.id}
                        </span>
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between mt-5 pt-3 border-t border-slate-800/40">
                    <span className="text-xs font-semibold text-emerald-400/90 flex items-center gap-1 bg-emerald-500/5 px-2.5 py-0.5 rounded-full border border-emerald-500/10">
                      <CheckCircle2 className="w-3 h-3" /> Indexed
                    </span>
                    <div className="flex gap-2">
                      <button
                        onClick={(e) => handleDelete(doc.id, e)}
                        className="p-2 text-slate-500 hover:text-red-400 hover:bg-slate-900 rounded-lg transition-colors"
                        title="Delete Document"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
