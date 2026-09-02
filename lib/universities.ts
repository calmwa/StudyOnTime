export interface University {
  id: string;
  name: string;
  shortName: string;
  domain: string;
  logoColor: string;
  state: string;
  popular?: boolean;
}

export const UNIVERSITIES: University[] = [
  {
    id: "uncc",
    name: "University of North Carolina at Charlotte",
    shortName: "UNC Charlotte",
    domain: "https://uncc.instructure.com",
    logoColor: "#046A38", // Green
    state: "NC",
    popular: true,
  },
  {
    id: "unc",
    name: "University of North Carolina at Chapel Hill",
    shortName: "UNC Chapel Hill",
    domain: "https://unc.instructure.com",
    logoColor: "#7BAFD4", // Carolina Blue
    state: "NC",
    popular: true,
  },
  {
    id: "ncsu",
    name: "North Carolina State University",
    shortName: "NC State",
    domain: "https://ncsu.instructure.com",
    logoColor: "#CC0000", // Red
    state: "NC",
    popular: true,
  },
  {
    id: "gatech",
    name: "Georgia Institute of Technology",
    shortName: "Georgia Tech",
    domain: "https://gatech.instructure.com",
    logoColor: "#B3A369", // Tech Gold
    state: "GA",
    popular: true,
  },
  {
    id: "purdue",
    name: "Purdue University",
    shortName: "Purdue",
    domain: "https://purdue.instructure.com",
    logoColor: "#CEB888", // Old Gold
    state: "IN",
    popular: true,
  },
  {
    id: "utaustin",
    name: "University of Texas at Austin",
    shortName: "UT Austin",
    domain: "https://utexas.instructure.com",
    logoColor: "#BF5700", // Burnt Orange
    state: "TX",
    popular: true,
  },
  {
    id: "ucf",
    name: "University of Central Florida",
    shortName: "UCF",
    domain: "https://ucf.instructure.com",
    logoColor: "#FFC904", // Bright Gold
    state: "FL",
    popular: true,
  },
  {
    id: "nyu",
    name: "New York University",
    shortName: "NYU",
    domain: "https://nyu.instructure.com",
    logoColor: "#57068C", // Violet
    state: "NY",
    popular: true,
  },
  {
    id: "uf",
    name: "University of Florida",
    shortName: "UF",
    domain: "https://ufl.instructure.com",
    logoColor: "#FA4616", // Gator Orange
    state: "FL",
  },
  {
    id: "osu",
    name: "Ohio State University",
    shortName: "Ohio State",
    domain: "https://osu.instructure.com",
    logoColor: "#BB0000", // Scarlet
    state: "OH",
  },
  {
    id: "vt",
    name: "Virginia Tech",
    shortName: "Virginia Tech",
    domain: "https://canvas.vt.edu",
    logoColor: "#861F41", // Chicago Maroon
    state: "VA",
  },
  {
    id: "uw",
    name: "University of Washington",
    shortName: "UW",
    domain: "https://canvas.uw.edu",
    logoColor: "#4B2E83", // Purple
    state: "WA",
  },
];

export function searchUniversities(query: string): University[] {
  if (!query || query.trim() === "") {
    return UNIVERSITIES;
  }
  const q = query.toLowerCase().trim();
  return UNIVERSITIES.filter(
    (u) =>
      u.name.toLowerCase().includes(q) ||
      u.shortName.toLowerCase().includes(q) ||
      u.domain.toLowerCase().includes(q) ||
      u.state.toLowerCase() === q
  );
}

export function findUniversityByDomain(domain: string): University | undefined {
  if (!domain) return undefined;
  const clean = domain.replace(/^https?:\/\//, "").replace(/\/$/, "").toLowerCase();
  return UNIVERSITIES.find((u) => {
    const uClean = u.domain.replace(/^https?:\/\//, "").replace(/\/$/, "").toLowerCase();
    return uClean === clean;
  });
}
