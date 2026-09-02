declare module "pdf-parse" {
  const parse: (data: Buffer) => Promise<{ text: string; numpages: number }>;
  export default parse;
}
