import './styles/global.css';
import { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import CanvasNetwork from './components/CanvasNetwork';
import Network3D from './components/Network3D';
import TitleBlock from './components/TitleBlock';
import Legend from './components/Legend';
import Panel from './components/Panel';
import Controls from './components/Controls';
import Tooltip from './components/Tooltip';
import SearchBar from './components/SearchBar';
import Footer from './components/Footer';
import HelpModal from './components/HelpModal';
import Onboarding from './components/Onboarding';
import Minimap from './components/Minimap';
import StatsPanel from './components/StatsPanel';
import ViewSettings from './components/ViewSettings';
import useColorScheme from './hooks/useColorScheme';
import DetailPanel from './components/DetailPanel';
import TimelineControl from './components/TimelineControl';
import PathFinder from './components/PathFinder';
import useKeyboardShortcuts from './hooks/useKeyboardShortcuts';
import { config, validateEnv, debug } from './config/env';
import { initializeFeatures, cleanupFeatures } from './config/featureRegistry';
import { gestureConfig } from './config/gesture';
import AirCursor from './components/AirCursor';
import { useGestureIntents } from './hooks/useGestureIntents';
import GestureStatus from './components/GestureStatus';
import { edgeKey, findPath, getNeighbors, isNodeVisible, stepInTime } from './utils/graph';
import { exportToSVG, generateShareLink, parseShareLink } from './utils/exportHelpers';

// Import data
import clustersData from './data/clusters.json';
import nodesData from './data/nodes.json';
import edgesData from './data/edges.json';
import descriptionsData from './data/descriptions.json';

// Validate environment on startup
if (config.debugMode) {
  validateEnv();
  debug.log('App initialized with config:', config);
}

const REDUCED_MOTION = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

function App() {
  const [data, setData] = useState({
    clusters: clustersData,
    nodes: nodesData,
    edges: edgesData,
    descriptions: descriptionsData
  });
  const [shared] = useState(() => parseShareLink(window.location.search, nodesData));

  const [view3d, setView3d] = useState(shared.view3d);
  const Network = view3d ? Network3D : CanvasNetwork;
  const [hoveredNode, setHoveredNode] = useState(null);
  const [selectedId, setSelectedId] = useState(shared.nodeId);
  const [mousePos, setMousePos] = useState({ x: 0, y: 0 });
  const [animating, setAnimating] = useState(!REDUCED_MOTION);
  const [showSettings, setShowSettings] = useState(false);
  const [searchState, setSearchState] = useState({ term: '', matchedIds: [] });
  const [hiddenClusters, setHiddenClusters] = useState(new Set());
  const [year, setYear] = useState(shared.year); // null = timeline off
  const [route, setRoute] = useState(
    shared.from || shared.to ? { from: shared.from, to: shared.to } : null
  ); // null = path finder closed
  // Camera request for the canvas; every new object is a new request
  const [focus, setFocus] = useState(() => {
    if (shared.nodeId) return { nodeId: shared.nodeId, zoom: shared.zoom };
    return shared.zoom ? { x: 0, y: 0, zoom: shared.zoom } : null;
  });
  // What the canvas is showing now, reported a few times a second
  const [view, setView] = useState({ x: 0, y: 0, zoom: 1, nodes: nodesData });
  const [isMobile, setIsMobile] = useState(window.innerWidth <= 768);

  useEffect(() => {
    const handleResize = () => setIsMobile(window.innerWidth <= 768);
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const nodeById = useMemo(() => new Map(data.nodes.map((n) => [n.id, n])), [data.nodes]);
  const years = useMemo(
    () => [...new Set(data.nodes.map((n) => n.year).filter((y) => y !== undefined))].sort((a, b) => a - b),
    [data.nodes]
  );
  const undatedCount = useMemo(() => data.nodes.filter((n) => n.year === undefined).length, [data.nodes]);

  const refs = useMemo(() => new Map(data.edges.map((e) => [edgeKey(e.source, e.target), e.refs])), [data.edges]);

  const selectedNode = nodeById.get(selectedId) || null;
  const neighbors = useMemo(() => {
    if (!selectedNode) return null;
    const { builtOn, ledTo } = getNeighbors(data.edges, selectedNode.id);
    const known = (ids) => ids.map((id) => nodeById.get(id)).filter(Boolean);
    return { builtOn: known(builtOn), ledTo: known(ledTo) };
  }, [selectedNode, data.edges, nodeById]);

  const path = useMemo(
    () => (route?.from && route?.to ? findPath(data.edges, route.from, route.to) : null),
    [route, data.edges]
  );

  // A path wins over the selected node's direct links
  const highlight = useMemo(() => {
    if (path) {
      return {
        ids: new Set(path),
        edges: new Set(path.slice(1).map((id, i) => edgeKey(path[i], id)))
      };
    }
    if (!selectedNode) return null;
    return {
      ids: new Set([selectedNode, ...neighbors.builtOn, ...neighbors.ledTo].map((n) => n.id)),
      edges: new Set([
        ...neighbors.builtOn.map((n) => edgeKey(n.id, selectedNode.id)),
        ...neighbors.ledTo.map((n) => edgeKey(selectedNode.id, n.id))
      ])
    };
  }, [path, selectedNode, neighbors]);

  const [framedPath, setFramedPath] = useState(null);
  if (path !== framedPath) {
    setFramedPath(path);
    if (path) setFocus({ nodeIds: path });
  }

  const toggleClusterVisibility = (clusterId) => {
    setHiddenClusters((prev) => {
      const next = new Set(prev);
      if (!next.delete(clusterId)) next.add(clusterId);
      return next;
    });
  };

  const { scheme, setScheme, isLight } = useColorScheme();
  const [viewSettings, setViewSettings] = useState({
    renderLabels: true,
    renderGlow: true,
    renderPulses: true,
    enableGestures: gestureConfig.enabled,
    theme: 'default'
  });

  const canvasSettings = useMemo(() => ({ ...viewSettings, isLight }), [viewSettings, isLight]);

  const handleToggleViewSetting = (key) => {
    setViewSettings((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSetTheme = (theme) => {
    setViewSettings((prev) => ({ ...prev, theme }));
  };

  const handleTourStepChange = useCallback((step) => {
    // Tour targets are camera offsets, so world coordinates are the negative
    if (step?.target) setFocus({ x: -step.target.x, y: -step.target.y, zoom: step.target.zoom });
  }, []);

  const searchInputRef = useRef(null);
  const canvasRef = useRef(null);

  // Stable callbacks: the canvas is memoised and must not re-render on every view update
  const handleNodeSelect = useCallback((node) => {
    setSelectedId(node.id);
    setRoute(null);
    setFocus({ nodeId: node.id });
  }, []);
  const handleResetView = useCallback(() => setFocus({ x: 0, y: 0, zoom: 1 }), []);
  const handleToggleAnimation = useCallback(() => setAnimating((prev) => !prev), []);

  const handleToggle3D = () => {
    setHoveredNode(null);
    setView3d((prev) => !prev);
  };

  useGestureIntents({
    // Like turning a page: sweep left for the next innovation in time, right for the previous one
    SWIPE: ({ payload }) => {
      const shown = data.nodes.filter((n) => isNodeVisible(n, hiddenClusters, year));
      const node = stepInTime(shown, selectedId, payload.direction === 'left' ? 1 : -1);
      if (node) handleNodeSelect(node);
    },
    CIRCLE: handleToggle3D
  }, { enabled: viewSettings.enableGestures });

  const nudge = (dx, dy) => () => setFocus({ dx, dy });
  useKeyboardShortcuts({
    'ctrl+k': () => searchInputRef.current?.focus(),
    escape: () => {
      searchInputRef.current?.blur();
      setHoveredNode(null);
      setSelectedId(null);
      setRoute(null);
    },
    ' ': handleToggleAnimation,
    r: handleResetView,
    arrowup: nudge(0, 50),
    arrowdown: nudge(0, -50),
    arrowleft: nudge(50, 0),
    arrowright: nudge(-50, 0)
  });

  const handleDataUpdate = (key, newData) => {
    setHoveredNode(null);
    setData((prev) => ({ ...prev, [key]: newData }));
  };

  const handleExportData = () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'neuro-chain-data.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleShare = async () => {
    const link = generateShareLink({
      nodeId: selectedId,
      ...(path ? route : {}),
      year,
      zoom: view.zoom,
      view3d
    });
    window.history.replaceState(null, '', link); // still copyable from the address bar if the clipboard is blocked
    await navigator.clipboard.writeText(link);
  };

  // Initialize optional features (like gestures) reactively
  useEffect(() => {
    gestureConfig.enabled = viewSettings.enableGestures;
    if (viewSettings.enableGestures) initializeFeatures();
    return cleanupFeatures;
  }, [viewSettings.enableGestures]);

  useEffect(() => {
    const initAudio = () => {
      import('./utils/SoundManager').then(({ soundManager }) => {
        soundManager.init();
      });
      window.removeEventListener('click', initAudio);
      window.removeEventListener('keydown', initAudio);
    };

    window.addEventListener('click', initAudio);
    window.addEventListener('keydown', initAudio);

    return () => {
      window.removeEventListener('click', initAudio);
      window.removeEventListener('keydown', initAudio);
    };
  }, []);

  return (
    <>
      <Network
        data={data}
        hoveredNode={hoveredNode}
        setHoveredNode={setHoveredNode}
        setMousePos={setMousePos}
        animating={animating}
        focus={focus}
        canvasRef={canvasRef}
        onNodeClick={handleNodeSelect}
        onResetView={handleResetView}
        onTogglePause={handleToggleAnimation}
        onViewChange={setView}
        viewSettings={canvasSettings}
        searchState={searchState}
        hiddenClusters={hiddenClusters}
        maxYear={year}
        highlight={highlight}
        reducedMotion={REDUCED_MOTION}
        gesturesEnabled={viewSettings.enableGestures}
      />

      <TitleBlock isMobile={isMobile} />

      <SearchBar
        nodes={data.nodes}
        clusters={data.clusters}
        onNodeSelect={handleNodeSelect}
        inputRef={searchInputRef}
        onSearchChange={setSearchState}
      />

      <Legend
        clusters={data.clusters}
        onFocusCluster={(cluster) => setFocus({ cluster })}
        hiddenClusters={hiddenClusters}
        onToggleCluster={toggleClusterVisibility}
        defaultCollapsed={isMobile}
      />

      {route && (
        <PathFinder
          nodes={data.nodes}
          route={route}
          path={path}
          refs={refs}
          onRouteChange={setRoute}
          onStepClick={(id) => setFocus({ nodeId: id, zoom: 1.2 })}
          onClose={() => setRoute(null)}
        />
      )}

      {selectedNode && !route ? (
        <DetailPanel
          node={selectedNode}
          cluster={data.clusters[selectedNode.cluster]}
          builtOn={neighbors.builtOn}
          ledTo={neighbors.ledTo}
          refs={refs}
          onNodeSelect={handleNodeSelect}
          onFindPath={() => setRoute({ from: selectedNode.id, to: null })}
          onClose={() => setSelectedId(null)}
        />
      ) : (
        <Panel data={data} onDataUpdate={handleDataUpdate} />
      )}

      <Controls
        animating={animating}
        onResetView={handleResetView}
        onToggleAnimation={handleToggleAnimation}
        onExportData={handleExportData}
        onExportSVG={() => exportToSVG(view.nodes, data.edges, data.clusters, 'bude-global-neuro-chain.svg')}
        onShare={handleShare}
        onToggleSettings={() => setShowSettings(!showSettings)}
        timelineOpen={year !== null}
        onToggleTimeline={() => setYear(year === null ? years[years.length - 1] : null)}
        pathOpen={route !== null}
        view3d={view3d}
        onToggle3D={handleToggle3D}
        onTogglePath={() => setRoute(route ? null : { from: selectedId, to: null })}
        canvasRef={canvasRef}
      />

      {showSettings && (
        <ViewSettings 
            settings={viewSettings}
            scheme={scheme}
            onSetScheme={setScheme}
            onToggleSetting={handleToggleViewSetting}
            onSetTheme={handleSetTheme}
            onClose={() => setShowSettings(false)}
        />
      )}
      
      <Tooltip
        hoveredNode={hoveredNode}
        mousePos={mousePos}
        clusters={data.clusters}
        edges={data.edges}
        descriptions={data.descriptions}
      />
      
      <StatsPanel
        nodes={data.nodes}
        edges={data.edges}
        clusters={data.clusters}
        defaultCollapsed={isMobile}
      />
      
      {!view3d && (
        <Minimap
          isLight={isLight}
          nodes={view.nodes}
          clusters={data.clusters}
          camera={view}
          zoom={view.zoom}
          onNavigate={(x, y) => setFocus({ x, y })}
          hoveredNode={hoveredNode}
          selectedNode={selectedNode}
        />
      )}
      
      <HelpModal />

      <Onboarding onStepChange={handleTourStepChange} />
      
      {viewSettings.enableGestures && <AirCursor />}
      <GestureStatus enabled={viewSettings.enableGestures} />
      
      <Footer />
      
      {year !== null && (
        <TimelineControl years={years} currentYear={year} undatedCount={undatedCount} onChange={setYear} />
      )}
    </>
  );
}

export default App;
