'use client';

import { useState, useEffect, useCallback } from 'react';
import ScriptureInput from '@/components/ScriptureInput';
import StudyBreakdown from '@/components/StudyBreakdown';
import TopicBreakdown from '@/components/TopicBreakdown';
import SavedStudies from '@/components/SavedStudies';
import ExportMenu from '@/components/ExportMenu';
import LanguageSelector from '@/components/LanguageSelector';
import { StudyResult, SavedStudy, TopicStudyResult, SavedTopicStudy, StudyMode, SupportedLanguage } from '@/types/study';
import { saveStudy, getAllStudies, saveTopicStudy, getAllTopicStudies } from '@/lib/storage';
import { getStoredLanguage, setStoredLanguage, t } from '@/lib/i18n';

export default function HomePage() {
  const [studyMode, setStudyMode] = useState<StudyMode>('verse');
  const [language, setLanguage] = useState<SupportedLanguage>('en');
  const [scripture, setScripture] = useState('');
  const [result, setResult] = useState<StudyResult | null>(null);
  const [topic, setTopic] = useState('');
  const [topicResult, setTopicResult] = useState<TopicStudyResult | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [savedStudies, setSavedStudies] = useState<SavedStudy[]>([]);
  const [savedTopicStudies, setSavedTopicStudies] = useState<SavedTopicStudy[]>([]);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [currentStudy, setCurrentStudy] = useState<SavedStudy | null>(null);
  const [currentTopicStudy, setCurrentTopicStudy] = useState<SavedTopicStudy | null>(null);
  const [mobileView, setMobileView] = useState<'input' | 'breakdown'>('input');

  // Load saved studies and language on mount
  useEffect(() => {
    setSavedStudies(getAllStudies());
    setSavedTopicStudies(getAllTopicStudies());
    setLanguage(getStoredLanguage());
  }, []);

  const handleLanguageChange = useCallback((newLang: SupportedLanguage) => {
    setLanguage(newLang);
    setStoredLanguage(newLang);
  }, []);

  const handleModeChange = useCallback((mode: StudyMode) => {
    setStudyMode(mode);
    setError(null);
  }, []);

  const handleStudy = useCallback(async (text: string) => {
    setScripture(text);
    setIsLoading(true);
    setError(null);
    setResult(null);
    setCurrentStudy(null);
    setMobileView('breakdown');

    try {
      const res = await fetch('/api/study', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scripture: text, language }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to generate study');
      }

      const data: StudyResult = await res.json();
      setResult(data);

      // Auto-save
      const saved = saveStudy(text, data);
      setCurrentStudy(saved);
      setSavedStudies((prev) => [saved, ...prev.filter((s) => s.key !== saved.key)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setIsLoading(false);
    }
  }, [language]);

  const handleTopicStudy = useCallback(async (topicText: string) => {
    setTopic(topicText);
    setIsLoading(true);
    setError(null);
    setTopicResult(null);
    setCurrentTopicStudy(null);
    setMobileView('breakdown');

    const SIMULATED_MIN_MS = 3000; // 3-second minimum for prebuilt topics
    const PREBUILT_THRESHOLD_MS = 800; // responses faster than this are prebuilt

    try {
      const fetchStart = Date.now();

      const res = await fetch('/api/topic-study', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ topic: topicText, language }),
      });

      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || 'Failed to generate topic study');
      }

      const data: TopicStudyResult = await res.json();
      const elapsed = Date.now() - fetchStart;

      // If the response was near-instant it came from the prebuilt cache.
      // Pad the wait time so it feels like it's being analysed.
      if (elapsed < PREBUILT_THRESHOLD_MS) {
        await new Promise((r) => setTimeout(r, SIMULATED_MIN_MS - elapsed));
      }

      setTopicResult(data);

      // Auto-save
      const saved = saveTopicStudy(topicText, data);
      setCurrentTopicStudy(saved);
      setSavedTopicStudies((prev) => [saved, ...prev.filter((s) => s.key !== saved.key)]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'An unexpected error occurred.');
    } finally {
      setIsLoading(false);
    }
  }, [language]);

  const handleSubmit = useCallback((text: string) => {
    if (studyMode === 'verse' || studyMode === 'bible') {
      handleStudy(text);
    } else {
      handleTopicStudy(text);
    }
  }, [studyMode, handleStudy, handleTopicStudy]);

  const handleLoadStudy = useCallback((study: SavedStudy) => {
    setStudyMode('verse');
    setScripture(study.scripture);
    setResult(study.result);
    setCurrentStudy(study);
    setError(null);
    setMobileView('breakdown');
  }, []);

  const handleLoadTopicStudy = useCallback((study: SavedTopicStudy) => {
    setStudyMode('topic');
    setTopic(study.topic);
    setTopicResult(study.result);
    setCurrentTopicStudy(study);
    setError(null);
    setMobileView('breakdown');
  }, []);

  const handleDeleteStudy = useCallback((key: string) => {
    setSavedStudies((prev) => prev.filter((s) => s.key !== key));
    if (currentStudy?.key === key) setCurrentStudy(null);
  }, [currentStudy]);

  const handleDeleteTopicStudy = useCallback((key: string) => {
    setSavedTopicStudies((prev) => prev.filter((s) => s.key !== key));
    if (currentTopicStudy?.key === key) setCurrentTopicStudy(null);
  }, [currentTopicStudy]);

  const activeResult = (studyMode === 'verse' || studyMode === 'bible') ? result : topicResult;
  const totalSaved = savedStudies.length + savedTopicStudies.length;

  return (
    <div className="main-wrapper">
      {/* Toolbar */}
      <div
        className="toolbar"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '12px 32px',
          borderBottom: '1px solid var(--border-mid)',
          background: 'var(--toolbar-bg)',
          backdropFilter: 'blur(10px)',
          gap: '12px',
          flexWrap: 'wrap',
          position: 'relative',
          zIndex: 1,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          {mobileView === 'breakdown' && (
            <button
              className="mobile-back-btn"
              onClick={() => setMobileView('input')}
              style={{
                background: 'none',
                border: 'none',
                color: 'var(--text-secondary)',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                marginRight: '8px',
                padding: '6px 0',
              }}
            >
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ display: 'block', flexShrink: 0 }}
              >
                <line x1="19" y1="12" x2="5" y2="12"></line>
                <polyline points="12 19 5 12 12 5"></polyline>
              </svg>
              <span>Back</span>
            </button>
          )}
          {activeResult && (
            <span className="badge badge-green animate-fade-up">
              ✓ Study complete
            </span>
          )}
          {isLoading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span className="pulse-dot" />
              <span style={{ fontSize: '13px', color: 'var(--text-secondary)' }}>
                {(studyMode === 'verse' || studyMode === 'bible') ? t('loadingVerse', language) : t('loadingTopic', language)}
              </span>
            </div>
          )}
          {error && (
            <span
              style={{
                fontSize: '13px',
                color: '#f87171',
                background: 'rgba(239,68,68,0.08)',
                border: '1px solid rgba(239,68,68,0.2)',
                borderRadius: '6px',
                padding: '4px 12px',
              }}
            >
              ⚠ {error}
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <LanguageSelector
            currentLanguage={language}
            onLanguageChange={handleLanguageChange}
          />

          {activeResult && mobileView === 'input' && (
            <button
              className="mobile-view-breakdown-btn"
              onClick={() => setMobileView('breakdown')}
              style={{
                background: 'var(--bg-card)',
                border: '1px solid var(--border-mid)',
                borderRadius: 'var(--radius-sm)',
                color: 'var(--text-primary)',
                fontSize: '13px',
                fontWeight: '500',
                padding: '8px 14px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
              }}
            >
              <span>Show Study</span>
              <svg
                width="14"
                height="14"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
                style={{ display: 'block', flexShrink: 0 }}
              >
                <line x1="5" y1="12" x2="19" y2="12"></line>
                <polyline points="12 5 19 12 12 19"></polyline>
              </svg>
            </button>
          )}
          {currentStudy && (studyMode === 'verse' || studyMode === 'bible') && <ExportMenu study={currentStudy} />}

          <button
            id="saved-studies-btn"
            onClick={() => setDrawerOpen(true)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              background: 'var(--bg-card)',
              border: '1px solid var(--border-mid)',
              borderRadius: 'var(--radius-sm)',
              color: 'var(--text-primary)',
              fontSize: '13px',
              fontWeight: '500',
              padding: '8px 14px',
              cursor: 'pointer',
              transition: 'all 200ms',
              position: 'relative',
            }}
            onMouseEnter={(e) => {
              (e.currentTarget as HTMLButtonElement).style.background = 'var(--bg-tab-active)';
              (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-brand)';
            }}
            onMouseLeave={(e) => {
              (e.currentTarget as HTMLButtonElement).style.background = 'var(--bg-card)';
              (e.currentTarget as HTMLButtonElement).style.borderColor = 'var(--border-mid)';
            }}
            aria-label={`View saved studies (${totalSaved})`}
          >
            {t('saved', language)}
            {totalSaved > 0 && (
              <span
                style={{
                  background: 'var(--bg-tab-active)',
                  color: 'var(--text-primary)',
                  border: '1px solid var(--border-brand)',
                  fontSize: '10px',
                  fontWeight: '700',
                  width: '18px',
                  height: '18px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                {totalSaved > 9 ? '9+' : totalSaved}
              </span>
            )}
          </button>
        </div>
      </div>

      {/* Split-screen layout */}
      <div
        className="split-layout"
        style={{
          display: 'grid',
          gridTemplateColumns: '1fr 1fr',
          gap: '0',
          flex: 1,
          minHeight: 0,
          overflow: 'hidden',
        }}
      >
        {/* Left: Scripture/Topic Input */}
        <div
          className={`input-panel ${mobileView === 'breakdown' ? 'mobile-hidden' : ''}`}
          style={{
            borderRight: '1px solid var(--border-subtle)',
            padding: '32px',
            overflowY: 'auto',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <ScriptureInput
            onSubmit={handleSubmit}
            isLoading={isLoading}
            studyMode={studyMode}
            onModeChange={handleModeChange}
            currentLanguage={language}
          />
        </div>

        {/* Right: Study/Topic Breakdown */}
        <div
          className={`card breakdown-panel ${mobileView === 'input' ? 'mobile-hidden' : ''}`}
          style={{
            margin: '16px',
            borderRadius: 'var(--radius-xl)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            height: 'calc(100% - 32px)',
          }}
        >
          {(studyMode === 'verse' || studyMode === 'bible') ? (
            <StudyBreakdown
              result={result}
              isLoading={isLoading}
              scripture={scripture}
              currentLanguage={language}
            />
          ) : (
            <TopicBreakdown
              result={topicResult}
              isLoading={isLoading}
              topic={topic}
              currentLanguage={language}
            />
          )}
        </div>
      </div>

      {/* Responsive mobile layout override */}
      <style>{`
        @media (max-width: 768px) {
          nav {
            padding: 0 16px !important;
          }
          .toolbar {
            padding: 12px 16px !important;
          }
          .split-layout {
            grid-template-columns: 1fr !important;
            height: 100% !important;
            overflow: hidden !important;
          }
          .input-panel {
            border-right: none !important;
            border-bottom: none !important;
            padding: 20px 16px !important;
            overflow-y: auto !important;
            height: 100% !important;
          }
          .breakdown-panel {
            margin: 0 !important;
            border-radius: 0 !important;
            border: none !important;
            height: 100% !important;
            overflow: hidden !important;
          }
          .mobile-hidden {
            display: none !important;
          }
        }
        @media (min-width: 769px) {
          .mobile-back-btn,
          .mobile-view-breakdown-btn {
            display: none !important;
          }
        }
      `}</style>

      {/* Saved Studies Drawer */}
      <SavedStudies
        studies={savedStudies}
        topicStudies={savedTopicStudies}
        onLoad={handleLoadStudy}
        onLoadTopic={handleLoadTopicStudy}
        onDelete={handleDeleteStudy}
        onDeleteTopic={handleDeleteTopicStudy}
        isOpen={drawerOpen}
        onClose={() => setDrawerOpen(false)}
      />
    </div>
  );
}
