export interface ParagraphItem {
  id: string;
  name: string;
  text: string;
}

/**
 * ============================================================================
 * ADD OR EDIT PARAGRAPHS MANUALLY BELOW
 * ============================================================================
 * Format for each paragraph object:
 * {
 *   id: "unique-id",
 *   name: "Paragraph Name Shown on Home Page",
 *   text: "Your full paragraph text goes here..."
 * }
 *
 * You can also paste paragraphs in bulk text format below in the
 * `RAW_PARAGRAPHS_FORMAT` string or via the "Add / Manage Paragraphs" button
 * directly on the home page using the format:
 *
 * # Paragraph Name
 * Paragraph text goes here...
 * ============================================================================
 */
export const RAW_PARAGRAPHS_FORMAT = `
# The Art of Mechanical Typing
Typing is more than just pressing keys on a board; it is a rhythm between thought and motion. When your fingers learn the natural pathways across the home row, the keyboard disappears and only the ideas remain. Consistent practice builds muscle memory, allowing every sentence to flow effortlessly onto the screen without breaking concentration.

# Morning by the Harbor
Early mist drifted across the quiet harbor as fishing boats prepared for the morning tide. Lanterns flickered along the wooden pier, casting long golden reflections over the dark water. Beyond the breakwater, the eastern horizon began to brighten with soft shades of copper and silver, promising calm seas for the journey ahead.

# Architecture of Software
Great software is built much like a timeless bridge or a well-lit library. Every module serves a clear purpose, every interface respects the person using it, and hidden complexity is tamed through simple, reliable patterns. When engineers write clean and thoughtful code, maintenance becomes a pleasure rather than a burden.

# Deep Forest Expedition
Beneath the towering canopy of ancient pines, the forest floor was covered in a quiet carpet of moss and fallen needles. Sunlight filtered through the high branches in narrow beams, illuminating dust motes dancing in the cool air. A narrow stream wound between granite boulders, carrying clear mountain water toward the distant valley.

# Space Exploration & Discovery
For centuries, humanity has looked up at the night sky and wondered what lies beyond our pale blue planet. Modern telescopes and robotic probes have transformed distant points of light into vivid worlds with canyons, ice volcanoes, and underground oceans. Each mission pushes the boundary of human curiosity further into the cosmos.

# Minimalist Design Philosophy
Simplicity in design is not the absence of detail, but the careful removal of everything that distracts from the core purpose. When typography, spacing, and contrast work in harmony, the user immediately understands where to look and how to act. Quiet interfaces respect human attention in an increasingly noisy world.

# The Clockmaker's Workshop
Inside the narrow workshop, hundreds of brass gears and delicate springs ticked in a gentle, overlapping symphony. The master clockmaker leaned over his oak workbench, adjusting an escapement wheel with a pair of fine steel tweezers. Patience and precision were the only tools that could capture time itself inside a pocket watch.

# High Altitude Mountaineering
Climbing above the timberline requires careful preparation, steady breathing, and deep respect for changing weather. As the air grows thin and the wind sweeps across exposed ridges of ice and stone, every step must be deliberate. Reaching the summit is only half the journey; returning safely to camp is the true measure of success.

# History of the Printing Press
The invention of movable metal type revolutionized the way human knowledge was preserved and shared across continents. Before printing presses, books were painstakingly copied by hand, making them rare treasures locked inside private collections. Suddenly, science, literature, and philosophy could travel as fast as paper could be printed.

# Sustainable Urban Gardens
Across busy city skylines, unused rooftops and concrete courtyards are being transformed into thriving green sanctuaries. Community gardens bring neighbors together to grow fresh herbs, heirloom tomatoes, and native wildflowers that support local pollinators. Even a small patch of soil can reconnect urban life with the cycles of nature.
`;

/**
 * Parses paragraphs written in the specific format:
 *
 * # Paragraph Name
 * Paragraph content...
 *
 * OR
 *
 * Paragraph Name :: Paragraph content...
 */
export function parseFormattedParagraphs(raw: string): ParagraphItem[] {
  const results: ParagraphItem[] = [];
  if (!raw || !raw.trim()) return results;

  const normalizedRaw = raw.replace(/\r\n/g, "\n").trim();

  // Check if it uses "# Title\nParagraph" blocks
  if (/^#\s+.+/m.test(normalizedRaw)) {
    const blocks = normalizedRaw.split(/(?=^#\s+)/m);
    blocks.forEach((block, index) => {
      const trimmed = block.trim();
      if (!trimmed) return;
      const lines = trimmed.split("\n");
      const firstLine = lines[0].replace(/^#\s+/, "").trim();
      const body = normalizeTypingText(lines.slice(1).join(" "));
      if (firstLine && body.length >= 10) {
        results.push({
          id: `para-${slugify(firstLine)}-${index}`,
          name: firstLine,
          text: body,
        });
      }
    });
    return results;
  }

  // Also support "Name :: Paragraph text" per block/line
  const entries = normalizedRaw.split(/\n\s*\n|\n(?=.+?::)/);
  entries.forEach((entry, index) => {
    const trimmed = entry.trim();
    if (!trimmed) return;
    const sepIdx = trimmed.indexOf("::");
    if (sepIdx > 0) {
      const name = trimmed.slice(0, sepIdx).trim();
      const body = normalizeTypingText(trimmed.slice(sepIdx + 2));
      if (name && body.length >= 10) {
        results.push({
          id: `para-${slugify(name)}-${index}`,
          name,
          text: body,
        });
      }
    }
  });

  return results;
}

export function normalizeTypingText(t: string): string {
  return t
    .replace(/[‘’‛]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[–—]/g, "-")
    .replace(/…/g, "...")
    .replace(/\u00A0/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function slugify(str: string): string {
  return str
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/(^-|-$)/g, "");
}

// You can also add objects directly to this array if you prefer JSON format:
export const EXTRA_MANUAL_PARAGRAPHS: ParagraphItem[] = [
  // Example:
  // {
  //   id: "my-custom-1",
  //   name: "My Custom Paragraph",
  //   text: "Type the paragraph text here and it will automatically appear in the dropdown on the home page."
  // }
];

export const DEFAULT_PARAGRAPHS: ParagraphItem[] = [
  ...parseFormattedParagraphs(RAW_PARAGRAPHS_FORMAT),
  ...EXTRA_MANUAL_PARAGRAPHS.map((p) => ({
    ...p,
    text: normalizeTypingText(p.text),
  })),
];
