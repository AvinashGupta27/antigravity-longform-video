import type { CSSProperties, ReactNode } from "react";
import { AbsoluteFill } from "remotion";
import { Audio } from "@remotion/media";

import type { EpisodeRenderPlan, PlannedEpisodeScene } from "../../../core/src/episode/index.mjs";
import {
  ImageStage,
  RevealMask,
  SceneSeries,
  SlideStage,
  TypewriterText,
  VideoStage,
  WordEmphasis,
} from "../stages/index";
import type { SceneDefinition } from "../stages/index";

export interface EpisodeThemeConfig {
  readonly preset: string;
  readonly colors: {
    readonly background: string;
    readonly surface: string;
    readonly text: string;
    readonly mutedText: string;
    readonly border: string;
    readonly primary: string;
    readonly secondary: string;
    readonly success: string;
    readonly warning: string;
    readonly danger: string;
  };
  readonly typography: {
    readonly bodyFont: string;
    readonly monoFont: string;
    readonly minimumTextPx: number;
    readonly lineHeight: number;
  };
  readonly motion: {
    readonly intensity: "subtle" | "balanced" | "energetic" | "aggressive";
    readonly transition: "clip-wipe" | "slide" | "shutter";
    readonly digitalZoomEnabled: boolean;
  };
  readonly layout: {
    readonly bottomSafeMarginPx: number;
    readonly hudMode: "off" | "minimal" | "full";
  };
}

export interface EpisodeCompositionProps {
  readonly video: {
    readonly width: number;
    readonly height: number;
    readonly fps: number;
  };
  readonly theme: EpisodeThemeConfig;
  readonly timeline: EpisodeRenderPlan;
  readonly voiceoverUrl: string;
  readonly sceneMediaUrls: Readonly<Record<string, string>>;
  readonly fontStylesheetUrl?: string;
}

const MOTION_DURATION_FRAMES: Record<EpisodeThemeConfig["motion"]["intensity"], number> = {
  subtle: 24,
  balanced: 18,
  energetic: 14,
  aggressive: 10,
};

function wrapWithReveal(
  mode: PlannedEpisodeScene["revealMode"],
  durationInFrames: number,
  distancePx: number,
  children: ReactNode,
) {
  if (mode === "slide") {
    return (
      <SlideStage direction="up" distancePx={distancePx} durationInFrames={durationInFrames}>
        {children}
      </SlideStage>
    );
  }
  if (mode === "mask") {
    return (
      <RevealMask direction="left" durationInFrames={durationInFrames}>
        {children}
      </RevealMask>
    );
  }
  return <>{children}</>;
}

function EpisodeSceneCard({
  scene,
  totalScenes,
  episodeTitle,
  theme,
  uiScale,
  mediaUrl,
}: {
  scene: PlannedEpisodeScene;
  totalScenes: number;
  episodeTitle: string;
  theme: EpisodeThemeConfig;
  uiScale: number;
  mediaUrl?: string;
}) {
  const revealDuration = Math.min(
    scene.durationInFrames,
    MOTION_DURATION_FRAMES[theme.motion.intensity] ?? 18,
  );
  const padX = Math.round(96 * uiScale);
  const padTop = Math.round(56 * uiScale);
  const padBottom = Math.round(Math.max(48, theme.layout.bottomSafeMarginPx) * uiScale);
  const minTextPx = Math.max(16, Math.round(theme.typography.minimumTextPx * uiScale));
  const hasMedia = Boolean(scene.media && mediaUrl);

  const fontBody = `"${theme.typography.bodyFont}", system-ui, sans-serif`;
  const fontMono = `"${theme.typography.monoFont}", ui-monospace, monospace`;

  const headlineStyle: CSSProperties = {
    margin: 0,
    fontFamily: fontBody,
    fontWeight: 700,
    fontSize: Math.round((hasMedia ? 52 : 66) * uiScale),
    lineHeight: 1.12,
    letterSpacing: -0.025 + "em",
    color: theme.colors.text,
  };

  const bodyCopyStyle: CSSProperties = {
    margin: 0,
    fontFamily: fontBody,
    fontWeight: 400,
    fontSize: Math.max(minTextPx, Math.round(28 * uiScale)),
    lineHeight: theme.typography.lineHeight,
    color: theme.colors.mutedText,
  };

  return (
    <AbsoluteFill
      style={{
        backgroundColor: theme.colors.background,
        color: theme.colors.text,
        fontFamily: fontBody,
        paddingLeft: padX,
        paddingRight: padX,
        paddingTop: padTop,
        paddingBottom: padBottom,
        boxSizing: "border-box",
        display: "flex",
        flexDirection: "column",
        justifyContent: "space-between",
      }}
    >
      {theme.layout.hudMode !== "off" ? (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "center",
            paddingBottom: Math.round(16 * uiScale),
            borderBottom: `1px solid ${theme.colors.border}`,
            fontFamily: fontMono,
            fontSize: Math.max(14, Math.round(16 * uiScale)),
            color: theme.colors.mutedText,
          }}
        >
          <span>{episodeTitle}</span>
          <span>
            {String(scene.index + 1).padStart(2, "0")} / {String(totalScenes).padStart(2, "0")}
          </span>
        </div>
      ) : (
        <div />
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: hasMedia ? "1.15fr 0.85fr" : "1fr",
          gap: Math.round(48 * uiScale),
          alignItems: "center",
          flex: 1,
          minHeight: 0,
          paddingTop: Math.round(24 * uiScale),
          paddingBottom: Math.round(24 * uiScale),
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", gap: Math.round(20 * uiScale) }}>
          {scene.kicker ? (
            <div
              style={{
                fontFamily: fontMono,
                fontWeight: 600,
                fontSize: Math.max(14, Math.round(18 * uiScale)),
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: theme.colors.primary,
              }}
            >
              {scene.kicker}
            </div>
          ) : null}

          {wrapWithReveal(
            scene.revealMode,
            revealDuration,
            Math.round(32 * uiScale),
            <h1 style={headlineStyle}>
              {scene.revealMode === "typewriter" ? (
                <TypewriterText
                  text={scene.headline}
                  durationInFrames={Math.max(12, Math.round(scene.durationInFrames * 0.55))}
                />
              ) : (
                scene.headline
              )}
            </h1>,
          )}

          {scene.caption ? <p style={bodyCopyStyle}>{scene.caption}</p> : null}

          {scene.words.length > 0 ? (
            <div
              style={{
                marginTop: Math.round(8 * uiScale),
                padding: `${Math.round(18 * uiScale)}px ${Math.round(22 * uiScale)}px`,
                backgroundColor: theme.colors.surface,
                border: `1px solid ${theme.colors.border}`,
                borderLeft: `${Math.max(4, Math.round(6 * uiScale))}px solid ${theme.colors.primary}`,
                borderRadius: Math.round(10 * uiScale),
                fontSize: Math.max(minTextPx, Math.round(30 * uiScale)),
                lineHeight: theme.typography.lineHeight,
              }}
            >
              <WordEmphasis
                words={scene.words}
                activeStyle={{
                  color: theme.colors.primary,
                  fontWeight: 700,
                  textDecoration: "underline",
                  textUnderlineOffset: "0.16em",
                }}
                inactiveStyle={{
                  color: theme.colors.text,
                  fontWeight: 400,
                }}
              />
            </div>
          ) : null}
        </div>

        {hasMedia && scene.media && mediaUrl ? (
          <div
            style={{
              width: "100%",
              aspectRatio: "16 / 9",
              backgroundColor: theme.colors.surface,
              border: `1px solid ${theme.colors.border}`,
              borderRadius: Math.round(12 * uiScale),
              overflow: "hidden",
            }}
          >
            {scene.media.kind === "video" ? (
              <VideoStage
                src={mediaUrl}
                alt={scene.media.alt}
                fit={scene.media.fit ?? "contain"}
                trimBefore={scene.media.trimBefore ?? 0}
                playbackRate={scene.media.playbackRate ?? 1}
                muted={scene.media.muted ?? true}
              />
            ) : (
              <ImageStage
                src={mediaUrl}
                alt={scene.media.alt}
                fit={scene.media.fit ?? "cover"}
              />
            )}
          </div>
        ) : null}
      </div>

      {theme.layout.hudMode === "full" ? (
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            fontFamily: fontMono,
            fontSize: Math.max(12, Math.round(14 * uiScale)),
            color: theme.colors.mutedText,
          }}
        >
          <span>{scene.id}</span>
          <span>{theme.preset}</span>
        </div>
      ) : (
        <div />
      )}
    </AbsoluteFill>
  );
}

/**
 * Renders a narration-led external episode using the repository's existing
 * scene sequencing, reveal, word-emphasis, and media stage primitives.
 */
export function EpisodeComposition({
  video,
  theme,
  timeline,
  voiceoverUrl,
  sceneMediaUrls,
  fontStylesheetUrl,
}: EpisodeCompositionProps) {
  const uiScale = video.width / 1920;

  const sceneDefinitions: SceneDefinition[] = timeline.scenes.map((scene) => ({
    id: scene.id,
    durationInFrames: scene.durationInFrames,
    ...(scene.transitionIn ? { transitionIn: scene.transitionIn } : {}),
    children: (
      <EpisodeSceneCard
        scene={scene}
        totalScenes={timeline.scenes.length}
        episodeTitle={timeline.title}
        theme={theme}
        uiScale={uiScale}
        mediaUrl={sceneMediaUrls[scene.id]}
      />
    ),
  }));

  return (
    <AbsoluteFill style={{ backgroundColor: theme.colors.background }}>
      {fontStylesheetUrl ? <link rel="stylesheet" href={fontStylesheetUrl} /> : null}
      {voiceoverUrl ? <Audio src={voiceoverUrl} /> : null}
      <SceneSeries scenes={sceneDefinitions} />
    </AbsoluteFill>
  );
}
