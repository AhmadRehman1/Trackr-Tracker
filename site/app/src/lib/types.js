// The list's tabs, in order; "All" comes last. Each is a set of listing
// kinds. In a file of its own (constants.js reads the page's address) so the
// Worker can use it too: "Find programmes for you" looks only through the
// types someone picks (site/src/suggest.js).
export const TYPES = [
  { id: "spring", label: "Spring weeks", kinds: ["Spring week"] },
  { id: "insight", label: "Insight", kinds: ["Insight day", "Insight programme", "Programme"] },
  { id: "internships", label: "Internships", kinds: ["Summer internship", "Off-cycle internship", "Internship"] },
  { id: "placements", label: "Placements", kinds: ["Placement"] },
  { id: "work", label: "Work experience", kinds: ["Work experience"] },
  { id: "events", label: "Events", kinds: ["Event"] },
  { id: "all", label: "All" },
];
