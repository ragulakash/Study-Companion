import React, { useState, useEffect, useRef } from 'react';
import { GitFork, BookOpen, AlertCircle, Info, Move } from 'lucide-react';

export default function GraphVisualizer({ selectedDoc }) {
  const [nodes, setNodes] = useState([]);
  const [edges, setEdges] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(null);
  
  // Selection/Hover states
  const [selectedNode, setSelectedNode] = useState(null);
  const [hoveredNodeId, setHoveredNodeId] = useState(null);
  const [draggedNodeId, setDraggedNodeId] = useState(null);

  const containerRef = useRef(null);
  const simulationRef = useRef(null);
  
  const width = 600;
  const height = 400;

  useEffect(() => {
    if (selectedDoc) {
      fetchGraph();
    } else {
      setNodes([]);
      setEdges([]);
      setSelectedNode(null);
    }
  }, [selectedDoc]);

  const fetchGraph = async () => {
    setLoading(true);
    setError(null);
    setSelectedNode(null);
    try {
      const response = await fetch(`http://localhost:8000/api/knowledge-graph/${selectedDoc.id}`);
      if (!response.ok) {
        throw new Error("Failed to fetch knowledge graph");
      }
      const data = await response.json();
      
      // Initialize node positions and velocities
      const initializedNodes = data.nodes.map((node, idx) => {
        // Place nodes in a circle initially to distribute them nicely
        const angle = (idx / data.nodes.length) * 2 * Math.PI;
        const radius = 120;
        return {
          ...node,
          x: width / 2 + Math.cos(angle) * radius,
          y: height / 2 + Math.sin(angle) * radius,
          vx: 0,
          vy: 0,
          fx: null, // Fixed coordinates for dragging
          fy: null
        };
      });

      setNodes(initializedNodes);
      setEdges(data.edges);
      
      if (initializedNodes.length > 0) {
        setSelectedNode(initializedNodes[0]);
      }
    } catch (err) {
      console.error(err);
      setError("Failed to load knowledge graph. Verify the backend service is running.");
    } finally {
      setLoading(false);
    }
  };

  // --- Force-Directed Layout Simulation Loop ---
  useEffect(() => {
    if (nodes.length === 0) return;

    const runSimulation = () => {
      setNodes(prevNodes => {
        const nextNodes = prevNodes.map(n => ({ ...n, vx: n.vx * 0.85, vy: n.vy * 0.85 })); // friction
        
        // 1. Repulsion between all nodes
        for (let i = 0; i < nextNodes.length; i++) {
          for (let j = i + 1; j < nextNodes.length; j++) {
            const dx = nextNodes[j].x - nextNodes[i].x;
            const dy = nextNodes[j].y - nextNodes[i].y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            
            if (dist < 220) {
              const force = (220 - dist) * 0.12;
              const fx = (dx / dist) * force;
              const fy = (dy / dist) * force;
              
              nextNodes[i].vx -= fx;
              nextNodes[i].vy -= fy;
              nextNodes[j].vx += fx;
              nextNodes[j].vy += fy;
            }
          }
        }

        // 2. Attraction along edges (spring forces)
        edges.forEach(edge => {
          const sourceNode = nextNodes.find(n => n.id === edge.source);
          const targetNode = nextNodes.find(n => n.id === edge.target);
          
          if (sourceNode && targetNode) {
            const dx = targetNode.x - sourceNode.x;
            const dy = targetNode.y - sourceNode.y;
            const dist = Math.sqrt(dx * dx + dy * dy) || 1;
            
            const restLength = 100;
            const k = 0.04; // stiffness
            const force = (dist - restLength) * k;
            
            const fx = (dx / dist) * force;
            const fy = (dy / dist) * force;
            
            sourceNode.vx += fx;
            sourceNode.vy += fy;
            targetNode.vx -= fx;
            targetNode.vy -= fy;
          }
        });

        // 3. Gravity pulling to center
        nextNodes.forEach(node => {
          const dx = width / 2 - node.x;
          const dy = height / 2 - node.y;
          const dist = Math.sqrt(dx * dx + dy * dy) || 1;
          node.vx += dx * 0.005;
          node.vy += dy * 0.005;
        });

        // 4. Update coordinates based on velocities
        nextNodes.forEach(node => {
          if (node.fx !== null && node.fy !== null) {
            node.x = node.fx;
            node.y = node.fy;
            node.vx = 0;
            node.vy = 0;
          } else {
            node.x += node.vx;
            node.y += node.vy;
          }

          // Boundary constraints
          node.x = Math.max(30, Math.min(width - 30, node.x));
          node.y = Math.max(30, Math.min(height - 30, node.y));
        });

        return nextNodes;
      });

      simulationRef.current = requestAnimationFrame(runSimulation);
    };

    simulationRef.current = requestAnimationFrame(runSimulation);
    
    return () => {
      if (simulationRef.current) {
        cancelAnimationFrame(simulationRef.current);
      }
    };
  }, [nodes.length, edges]);

  // --- Drag and Drop Logic ---
  const handleMouseDown = (nodeId, e) => {
    e.preventDefault();
    setDraggedNodeId(nodeId);
    
    setNodes(prev => prev.map(n => {
      if (n.id === nodeId) {
        return { ...n, fx: n.x, fy: n.y };
      }
      return n;
    }));
  };

  const handleMouseMove = (e) => {
    if (!draggedNodeId || !containerRef.current) return;
    
    const rect = containerRef.current.getBoundingClientRect();
    const mouseX = ((e.clientX - rect.left) / rect.width) * width;
    const mouseY = ((e.clientY - rect.top) / rect.height) * height;

    setNodes(prev => prev.map(n => {
      if (n.id === draggedNodeId) {
        return { ...n, fx: mouseX, fy: mouseY, x: mouseX, y: mouseY };
      }
      return n;
    }));
  };

  const handleMouseUp = () => {
    if (!draggedNodeId) return;
    
    setNodes(prev => prev.map(n => {
      if (n.id === draggedNodeId) {
        return { ...n, fx: null, fy: null };
      }
      return n;
    }));
    
    setDraggedNodeId(null);
  };

  // Helper to color node categories
  const getNodeColor = (type) => {
    const t = type.toLowerCase();
    if (t.includes('algorithm')) return { fill: '#059669', stroke: '#34d399', glow: 'rgba(52,211,153,0.3)' }; // Emerald
    if (t.includes('system')) return { fill: '#7c3aed', stroke: '#a78bfa', glow: 'rgba(167,139,250,0.3)' }; // Violet
    if (t.includes('definition')) return { fill: '#2563eb', stroke: '#60a5fa', glow: 'rgba(96,165,250,0.3)' }; // Blue
    return { fill: '#d97706', stroke: '#fbbf24', glow: 'rgba(251,191,36,0.3)' }; // Amber/Default
  };

  // Highlight connection state
  const isConnected = (nId1, nId2) => {
    return edges.some(e => 
      (e.source === nId1 && e.target === nId2) || 
      (e.source === nId2 && e.target === nId1)
    );
  };

  if (!selectedDoc) {
    return (
      <div className="flex flex-col items-center justify-center py-20 px-4 glass-panel rounded-3xl text-center max-w-xl mx-auto space-y-4">
        <GitFork className="w-12 h-12 text-indigo-400 animate-bounce" />
        <h3 className="font-bold text-xl text-slate-200">Unlock Concept Graph</h3>
        <p className="text-sm text-slate-500 leading-relaxed">
          Please select a document from the active selector in the sidebar to visualize the AI-extracted knowledge relationships and interconnectivity map.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col gap-1.5">
        <h2 className="text-3xl font-extrabold tracking-tight bg-gradient-to-r from-slate-100 to-slate-400 bg-clip-text text-transparent flex items-center gap-2">
          Concept Graph
        </h2>
        <p className="text-sm text-slate-400">
          Interactive knowledge map generated by Gemini showing core concepts and relationships extracted from your document.
        </p>
      </div>

      {error && (
        <div className="flex items-center gap-3 p-4 rounded-xl border border-red-950 bg-red-950/20 text-red-400 text-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <p>{error}</p>
        </div>
      )}

      {loading ? (
        <div className="glass-panel py-24 rounded-3xl flex flex-col items-center justify-center space-y-4">
          <div className="w-12 h-12 border-4 border-indigo-500/30 border-t-indigo-500 rounded-full animate-spin" />
          <p className="font-semibold text-slate-200 animate-pulse">Mapping relationships...</p>
        </div>
      ) : (
        nodes.length > 0 && (
          <div className="flex flex-col lg:flex-row gap-6">
            
            {/* Graph Canvas Panel */}
            <div className="flex-1 glass-panel rounded-3xl p-5 border border-slate-800/80 flex flex-col items-center justify-center relative min-h-[400px]">
              
              {/* Drag instruction notice */}
              <div className="absolute top-4 left-4 flex items-center gap-1.5 text-[10px] text-slate-500 font-bold uppercase tracking-wider bg-slate-950/40 px-2.5 py-1 rounded-full border border-slate-800">
                <Move className="w-3.5 h-3.5" /> Drag nodes to adjust
              </div>

              {/* Dynamic SVG Visualizer */}
              <svg
                ref={containerRef}
                viewBox={`0 0 ${width} ${height}`}
                className="w-full h-auto select-none"
                onMouseMove={handleMouseMove}
                onMouseUp={handleMouseUp}
                onMouseLeave={handleMouseUp}
              >
                {/* 1. Connections/Edges render */}
                {edges.map((edge, idx) => {
                  const sourceNode = nodes.find(n => n.id === edge.source);
                  const targetNode = nodes.find(n => n.id === edge.target);
                  
                  if (!sourceNode || !targetNode) return null;

                  const isEdgeHovered = hoveredNodeId === edge.source || hoveredNodeId === edge.target;
                  const isEdgeSelected = selectedNode && (selectedNode.id === edge.source || selectedNode.id === edge.target);

                  return (
                    <g key={idx}>
                      <line
                        x1={sourceNode.x}
                        y1={sourceNode.y}
                        x2={targetNode.x}
                        y2={targetNode.y}
                        className="transition-all duration-300"
                        stroke={isEdgeSelected ? '#818cf8' : isEdgeHovered ? '#6366f1' : '#334155'}
                        strokeWidth={isEdgeSelected ? 2.5 : isEdgeHovered ? 1.8 : 1}
                        strokeDasharray={isEdgeSelected ? "4" : undefined}
                      />
                      {/* Edge Label on hover */}
                      {isEdgeHovered && (
                        <text
                          x={(sourceNode.x + targetNode.x) / 2}
                          y={(sourceNode.y + targetNode.y) / 2 - 4}
                          fill="#818cf8"
                          fontSize="9"
                          fontWeight="bold"
                          textAnchor="middle"
                          className="bg-slate-950 px-1 py-0.5 rounded pointer-events-none"
                        >
                          {edge.relationship}
                        </text>
                      )}
                    </g>
                  );
                })}

                {/* 2. Concepts/Nodes render */}
                {nodes.map((node) => {
                  const color = getNodeColor(node.type);
                  const isNodeSelected = selectedNode && selectedNode.id === node.id;
                  const isNodeHovered = hoveredNodeId === node.id;
                  
                  // Compute opacity: fade other nodes if something is hovered
                  let opacity = 1.0;
                  if (hoveredNodeId && hoveredNodeId !== node.id && !isConnected(hoveredNodeId, node.id)) {
                    opacity = 0.25;
                  }

                  return (
                    <g
                      key={node.id}
                      className="cursor-pointer transition-opacity duration-300"
                      style={{ opacity }}
                      onMouseDown={(e) => handleMouseDown(node.id, e)}
                      onClick={() => setSelectedNode(node)}
                      onMouseEnter={() => setHoveredNodeId(node.id)}
                      onMouseLeave={() => setHoveredNodeId(null)}
                    >
                      {/* Glow representation */}
                      {(isNodeSelected || isNodeHovered) && (
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={20}
                          fill={color.stroke}
                          className="animate-ping"
                          style={{ opacity: 0.15, animationDuration: '2s' }}
                        />
                      )}
                      
                      {/* Node circle */}
                      <circle
                        cx={node.x}
                        cy={node.y}
                        r={12}
                        fill={color.fill}
                        stroke={isNodeSelected ? '#ffffff' : color.stroke}
                        strokeWidth={isNodeSelected ? 2.5 : 1.5}
                        className="transition-transform duration-200 hover:scale-110"
                      />

                      {/* Node text label */}
                      <text
                        x={node.x}
                        y={node.y + 24}
                        fill={isNodeSelected ? '#ffffff' : '#e2e8f0'}
                        fontSize="9"
                        fontWeight={isNodeSelected ? "bold" : "500"}
                        textAnchor="middle"
                        className="pointer-events-none"
                      >
                        {node.label}
                      </text>
                    </g>
                  );
                })}
              </svg>

            </div>

            {/* Inspector Details Panel */}
            <div className="w-full lg:w-80 flex flex-col gap-4">
              <div className="glass-panel p-5 rounded-3xl flex-1 flex flex-col justify-between min-h-[300px]">
                <div>
                  <h3 className="font-bold text-xs uppercase text-slate-400 tracking-wider flex items-center gap-1.5 border-b border-slate-800 pb-2 mb-4">
                    <Info className="w-3.5 h-3.5 text-indigo-400" />
                    Concept Inspector
                  </h3>

                  {selectedNode ? (
                    <div className="space-y-4 animate-fade-in">
                      <div>
                        <h4 className="font-extrabold text-slate-200 text-base">{selectedNode.label}</h4>
                        <span className="text-[9px] uppercase font-bold text-indigo-400 bg-indigo-500/5 px-2 py-0.5 rounded border border-indigo-500/10 inline-block mt-1">
                          Category: {selectedNode.type}
                        </span>
                      </div>
                      <p className="text-xs text-slate-400 leading-relaxed font-sans">
                        {selectedNode.description}
                      </p>
                    </div>
                  ) : (
                    <div className="flex flex-col items-center justify-center text-center py-10 space-y-2">
                      <BookOpen className="w-8 h-8 text-slate-700 animate-pulse" />
                      <p className="font-medium text-xs text-slate-400">Select a Concept Node</p>
                      <p className="text-[10px] text-slate-600">Click on any colored node in the graph map to review definitions.</p>
                    </div>
                  )}
                </div>

                {/* Legend explanation */}
                {selectedNode && (
                  <div className="pt-4 border-t border-slate-800/80 mt-6 space-y-2.5">
                    <span className="text-[9px] uppercase font-bold text-slate-500 tracking-wider block">Graph Legend</span>
                    <div className="grid grid-cols-2 gap-2 text-[10px] text-slate-400">
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                        <span>Algorithms</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-full bg-violet-500" />
                        <span>Systems</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-full bg-blue-500" />
                        <span>Definitions</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <div className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                        <span>Core/Other</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>

          </div>
        )
      )}
    </div>
  );
}
