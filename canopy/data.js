// One floating screen per design. Everything written on the screens and in previews/ is filler.
const DESIGNS = [
  ['velocity', 'Velocity', 'Fast, loud and slanted'],
  ['vinyl', 'Vinyl', 'Your work, track by track'],
  ['orbit', 'Orbit', 'Glass around a particle planet'],
  ['signal', 'Signal', 'A terminal you can talk to'],
  ['reel', 'Reel', 'Your work as a film'],
  ['blueprint', 'Blueprint', 'A set of drawings'],
];

export const PORTFOLIOS = DESIGNS.map(([template, title, role], i) => ({
  code: String(i + 1).padStart(2, '0'), template, title, role, accent: '#ff5a36',
  name: 'Your Name', job: 'Your role', headline: 'Your headline goes here.', tagline: 'Your role. One line about what you do.',
  skills: ['Skill one', 'Skill two', 'Skill three'],
  projects: [['Project one', 'A short line about what it does.'], ['Project two', 'Who it is for and why it matters.']],
}));

// the last screen is not a design: it says more are on the way
PORTFOLIOS.push({ ...PORTFOLIOS[0], code: String(DESIGNS.length + 1).padStart(2, '0'), template: 'soon', title: 'More soon', role: 'New designs in the works', soon: true });

export const content = (p) => ({
  name: p.name, headline: p.headline, intro: p.tagline, email: 'hello@example.com', accent: p.accent,
  about: 'This is where a few sentences about you go: what you make, how you like to work and what you want to do next. Keep it short and plain.',
  skills: [...p.skills, 'Skill four', 'Skill five', 'Skill six', 'Skill seven'],
  projects: [...p.projects, ['Project three', 'Add the problem you set out to solve.'], ['Project four', 'Say what changed once it was built.']]
    .map(([title, description]) => ({ title, description, link: '' })),
  experience: [
    { role: 'Role title', place: 'Company name', years: '2026', description: 'One or two lines about what you did there and what came of it.' },
    { role: 'Earlier role', place: 'Team or club name', years: '2025', description: 'Mention something you built, ran or improved.' },
  ],
  education: [
    { institution: 'Your university', degree: 'Your degree', years: '2023 - 2027' },
    { institution: 'Your school', degree: 'Your subjects', years: '2021 - 2023' },
  ],
});
