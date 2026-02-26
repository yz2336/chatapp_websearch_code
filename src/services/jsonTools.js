// Tools for working with YouTube channel JSON inside the chat app.
// The JSON is expected to have the shape:
// {
//   channel: { ... },
//   fetchedAt: "...",
//   videoCount: N,
//   videos: [
//     {
//       title, description, transcript, duration_seconds,
//       publishedAt, view_count, like_count, comment_count, url, thumbnail, ...
//     },
//   ]
// }

// ── Tool declarations sent to Gemini ──────────────────────────────────────────

export const JSON_TOOL_DECLARATIONS = [
  {
    name: 'generateImage',
    description:
      'Generate a new illustrative image (e.g., thumbnail mockup or concept art) ' +
      'based on a natural language prompt and the anchor image the user has uploaded. ' +
      'Use this when the user asks to design, remix, or brainstorm a thumbnail or visual idea ' +
      'for the current YouTube channel or one of its videos. The tool returns an image ' +
      'that the UI will display in the chat with download and enlarge controls.',
    parameters: {
      type: 'OBJECT',
      properties: {
        prompt: {
          type: 'STRING',
          description:
            'Detailed description of the image to create, including style, colors, and any reference to the anchor image.',
        },
      },
      required: ['prompt'],
    },
  },
  {
    name: 'plot_metric_vs_time',
    description:
      'Plot a numeric metric for the channel videos versus their publish date. ' +
      'Use this when the user asks for a chart of views, likes, comments, or duration over time. ' +
      'The tool returns structured chart data that the UI renders as an interactive React chart ' +
      'that can be enlarged and downloaded as an image.',
    parameters: {
      type: 'OBJECT',
      properties: {
        metric_field: {
          type: 'STRING',
          description:
            'Exact numeric field from each video object to plot on the y-axis, ' +
            'for example "view_count", "like_count", "comment_count", or "duration_seconds".',
        },
      },
      required: ['metric_field'],
    },
  },
  {
    name: 'play_video',
    description:
      'Select a single video from the loaded channel JSON so the UI can show a clickable card ' +
      'with its title and thumbnail that opens the video on YouTube in a new browser tab. ' +
      'Use this when the user asks to "play", "open", or "show" a specific video by title, ' +
      'by ordinal position (e.g. first, second, third), or by a criterion like "most viewed".',
    parameters: {
      type: 'OBJECT',
      properties: {
        // At least one of these selectors should be provided.
        title_query: {
          type: 'STRING',
          description:
            'Optional fuzzy title query, e.g. "asbestos", "entropy", or a full title. ' +
            'Use this when the user names or describes a video.',
        },
        ordinal: {
          type: 'NUMBER',
          description:
            'Optional 1-based index into the videos list (1 = first, 2 = second, etc.). ' +
            'Use this when the user says things like "play the first video".',
        },
        most_viewed: {
          type: 'BOOLEAN',
          description:
            'Set to true when the user asks for "most viewed", "highest views", or similar. ' +
            'When true, ignore ordinal and pick the video with the largest view_count.',
        },
      },
      required: [],
    },
  },
  {
    name: 'compute_stats_json',
    description:
      'Compute descriptive statistics (mean, median, standard deviation, min, max, and count) ' +
      'for a numeric field in the channel JSON videos array. ' +
      'Use this when the user asks for statistics, averages, distribution, or spread of metrics ' +
      'such as view_count, like_count, comment_count, or duration_seconds.',
    parameters: {
      type: 'OBJECT',
      properties: {
        field: {
          type: 'STRING',
          description:
            'Exact numeric field in each video object to analyze, e.g. "view_count", "like_count", ' +
            '"comment_count", or "duration_seconds".',
        },
      },
      required: ['field'],
    },
  },
];

// ── Helpers ───────────────────────────────────────────────────────────────────

const isNumeric = (v) => {
  const n = typeof v === 'string' ? Number(v.replace(/,/g, '')) : Number(v);
  return Number.isFinite(n);
};

const toNumber = (v) => {
  const n = typeof v === 'string' ? Number(v.replace(/,/g, '')) : Number(v);
  return Number.isFinite(n) ? n : NaN;
};

const median = (sorted) =>
  sorted.length % 2 === 0
    ? (sorted[sorted.length / 2 - 1] + sorted[sorted.length / 2]) / 2
    : sorted[Math.floor(sorted.length / 2)];

const summarizeNumericFields = (videos) => {
  if (!Array.isArray(videos) || !videos.length) return { numericFields: [] };
  const sample = videos[0];
  const keys = Object.keys(sample);
  const numericFields = keys.filter((k) => videos.some((v) => isNumeric(v[k])));
  return { numericFields };
};

export const buildChannelSummary = (json) => {
  if (!json || !Array.isArray(json.videos)) return '';
  const { numericFields } = summarizeNumericFields(json.videos);
  const lines = [];
  lines.push(
    `You have a YouTube channel JSON object with ${json.videos.length} videos. ` +
      'Each video is an object in the "videos" array.'
  );
  if (numericFields.length) {
    lines.push(
      `Important numeric fields you can analyze include: ${numericFields
        .map((f) => `"${f}"`)
        .join(', ')}.`
    );
  }
  lines.push(
    'When you need plots or statistics, always refer to these field names exactly as they appear.'
  );
  return lines.join(' ');
};

// ── Client-side executor for JSON tools ──────────────────────────────────────

// context: { channelJson, anchorImages }
export const executeJsonTool = (toolName, args, context) => {
  const { channelJson, anchorImages } = context || {};
  const videos = Array.isArray(channelJson?.videos) ? channelJson.videos : [];
  const availableFields = videos.length ? Object.keys(videos[0]) : [];

  switch (toolName) {
    case 'compute_stats_json': {
      const field = args.field;
      const values = videos.map((v) => toNumber(v[field])).filter((n) => Number.isFinite(n));
      if (!values.length) {
        return {
          error: `No numeric data found for field "${field}". Available fields: ${availableFields.join(
            ', '
          )}`,
        };
      }
      const sorted = [...values].sort((a, b) => a - b);
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      const variance =
        values.reduce((acc, v) => acc + (v - mean) ** 2, 0) / values.length;
      return {
        field,
        count: values.length,
        mean,
        median: median(sorted),
        std: Math.sqrt(variance),
        min: sorted[0],
        max: sorted[sorted.length - 1],
      };
    }

    case 'plot_metric_vs_time': {
      const field = args.metric_field;
      if (!videos.length) {
        return { error: 'No videos loaded in channel JSON.' };
      }
      const points = videos
        .map((v) => {
          const t =
            v.publishedAt || v.release_date || v.releaseDate || v.timestamp || null;
          const y = toNumber(v[field]);
          if (!t || !Number.isFinite(y)) return null;
          return {
            date: t,
            value: y,
            title: v.title || '',
          };
        })
        .filter(Boolean)
        .sort((a, b) => new Date(a.date) - new Date(b.date));

      if (!points.length) {
        return {
          error: `Could not build a time series for "${field}". Check that it exists and is numeric.`,
        };
      }

      return {
        _chartType: 'yt_metric_vs_time',
        metricField: field,
        points,
      };
    }

    case 'play_video': {
      if (!videos.length) {
        return { error: 'No videos loaded in channel JSON.' };
      }
      const { title_query, ordinal, most_viewed } = args || {};
      let chosen = null;

      if (most_viewed) {
        chosen = [...videos].sort(
          (a, b) => (toNumber(b.view_count) || 0) - (toNumber(a.view_count) || 0)
        )[0];
      } else if (typeof ordinal === 'number' && ordinal >= 1) {
        const idx = Math.floor(ordinal) - 1;
        if (idx >= 0 && idx < videos.length) chosen = videos[idx];
      }

      if (!chosen && title_query && title_query.trim()) {
        const q = title_query.toLowerCase();
        chosen =
          videos.find((v) => String(v.title || '').toLowerCase().includes(q)) ||
          videos.find((v) =>
            String(v.description || '').toLowerCase().includes(q)
          );
      }

      if (!chosen) {
        chosen = videos[0];
      }

      return {
        _chartType: 'video_card',
        title: chosen.title || 'Video',
        description: chosen.description || '',
        thumbnail: chosen.thumbnail || chosen.thumbnail_url || null,
        url: chosen.url || chosen.video_url || null,
      };
    }

    case 'generateImage': {
      const prompt = args.prompt || '';
      const anchor = Array.isArray(anchorImages) && anchorImages.length > 0
        ? anchorImages[anchorImages.length - 1]
        : null;

      // This is a lightweight, deterministic "generation" that produces a
      // client-side composited image from the anchor plus the prompt text.
      // It gives the user a concrete visual they can download and enlarge.
      if (!anchor) {
        return {
          error:
            'No anchor image is available. Ask the user to drag a reference image into the chat and try again.',
        };
      }

      const dataUrl = `data:${anchor.mimeType};base64,${anchor.data}`;
      return {
        _chartType: 'generatedImage',
        baseImageDataUrl: dataUrl,
        prompt,
        anchorName: anchor.name || 'anchor-image',
      };
    }

    default:
      return { error: `Unknown JSON tool: ${toolName}` };
  }
};

