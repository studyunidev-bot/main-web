export type TesterCase = {
  id: string;
  title: string;
  role: string;
  pages?: readonly string[];
  api?: readonly string[];
  steps: readonly string[];
  expected: string;
};

export type TesterSection = {
  id: string;
  title: string;
  cases: readonly TesterCase[];
};
