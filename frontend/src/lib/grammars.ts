// sample input strings for the textbook grammars in grammars/
export const SAMPLE_INPUT: Record<string, string> = {
  expr: "id+id*id", expr_ll1: "id+id*id", expr_ambiguous: "id+id*id",
  dangling_else: "if cond then if cond then other else other",
  dangling_else_fixed: "if cond then if cond then other else other",
  backtrack: "cad", indirect_left_rec: "bdca", left_factor: "ibtaea",
  balanced: "(())()", ab_equal: "abab", prefix: "+a*aa",
  lr_l_eq_r: "*id=id", lr1_cc: "cdcd", expr_ambiguous_prec: "id+id*id+id",
};
