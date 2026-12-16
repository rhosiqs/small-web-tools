/** Starter diagrams, one per common Mermaid type. */
export const TEMPLATES = {
  flowchart: `flowchart TD
    A[Open the tool] --> B{Need a file?}
    B -- No --> C[Paste text]
    B -- Yes --> D[Drop a file]
    C --> E([Download result])
    D --> E`,
  sequence: `sequenceDiagram
    participant You
    participant Browser
    You->>Browser: Paste a diagram
    Browser->>Browser: Render on this device
    Browser-->>You: Preview
    You->>Browser: Download PNG`,
  class: `classDiagram
    class Tool {
      +String name
      +open()
    }
    class Diagram {
      +String source
      +render() SVG
    }
    Tool "1" --> "*" Diagram : makes`,
  gantt: `gantt
    title Release plan
    dateFormat YYYY-MM-DD
    section Build
    Design      :done, d1, 2026-01-05, 7d
    Code        :active, c1, after d1, 14d
    section Ship
    Test        :t1, after c1, 5d
    Launch      :milestone, after t1, 0d`,
  pie: `pie title Where time goes
    "Writing" : 45
    "Reviewing" : 30
    "Meetings" : 25`,
  mindmap: `mindmap
  root((Small tools))
    Make
      QR codes
      Passwords
    Convert
      Colours
      Dates
    Text
      Markdown
      Diagrams`,
} as const;

export type TemplateId = keyof typeof TEMPLATES;
export const TEMPLATE_IDS = Object.keys(TEMPLATES) as TemplateId[];

export const THEMES = ['default', 'neutral', 'dark', 'forest'] as const;
export type DiagramTheme = (typeof THEMES)[number];

/** Solid background behind each theme, used for the preview and exports. */
export const THEME_BACKGROUND: Record<DiagramTheme, string> = {
  default: '#FFFFFF',
  neutral: '#FFFFFF',
  forest: '#FFFFFF',
  dark: '#1E1E1E',
};
