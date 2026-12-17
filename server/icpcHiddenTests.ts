// Server-only hidden test cases for ICPC Academy problems.
// NEVER import this module from client-side src/ code.

export interface ServerHiddenTestCase {
  stdin: string;
  expectedStdout: string;
}

export const SERVER_ICPC_HIDDEN_TESTS: Record<string, ServerHiddenTestCase[]> = {
  icpc_a_lab_pairs: [
    { stdin: '4 10\n5 5 5 5', expectedStdout: '6' },
    { stdin: '4 3\n1 2 3 4', expectedStdout: '1' },
    { stdin: '3 100\n10 20 30', expectedStdout: '0' },
  ],
  bank_f_fast_sum: [
    { stdin: '2\n3\n1000000000 1000000000 1000000000\n2\n-5 5', expectedStdout: '3000000000\n0' },
    { stdin: '1\n1\n42', expectedStdout: '42' },
  ],
  bank_f_eof_max: [
    { stdin: '-100 -50\n-1\n-999', expectedStdout: '-1 4' },
    { stdin: '7', expectedStdout: '7 1' },
  ],
  bank_f_strict_peaks: [
    { stdin: '1\n10', expectedStdout: '0' },
    { stdin: '5\n1 4 2 6 1', expectedStdout: '2' },
    { stdin: '5\n5 5 5 5 5', expectedStdout: '0' },
  ],
  bank_f_clamp_badge: [
    { stdin: '3 -5 5\n-10 0 9', expectedStdout: '-5 0 5' },
    { stdin: '4 100 200\n150 100 200 500', expectedStdout: '150 100 200 200' },
  ],
  icpc_b_bracket_audit: [
    { stdin: '((()))[]{}', expectedStdout: 'YES' },
    { stdin: '((]', expectedStdout: 'NO' },
    { stdin: '}', expectedStdout: 'NO' },
  ],
  bank_f_overflow_area: [
    { stdin: '2\n500000 500000\n1000000000 1000000000', expectedStdout: '250000000000\n1000000000000000000' },
  ],
  bank_f_array_sum64: [
    { stdin: '2 100000 100000\n1000000000 1000000000', expectedStdout: 'NO' },
    { stdin: '2 100000 100000\n9999999999 2', expectedStdout: 'YES' },
  ],
  bank_f_max_diff_pair: [
    { stdin: '4\n9 7 4 1', expectedStdout: '0' },
    { stdin: '5\n2 10 1 11 3', expectedStdout: '10' },
  ],
  bank_f_freq_anagram: [
    { stdin: 'abc\ncab', expectedStdout: 'YES' },
    { stdin: 'aab\nabb', expectedStdout: 'NO' },
  ],
  bank_f_rotate_shift: [
    { stdin: '4 1000000000\n1 2 3 4', expectedStdout: '1 2 3 4' },
    { stdin: '4 1\n10 20 30 40', expectedStdout: '20 30 40 10' },
  ],
  bank_f_team_sort: [
    { stdin: '3\nZed 3 100\nAce 3 100\nBob 3 90', expectedStdout: 'Bob\nAce\nZed' },
  ],
  bank_f_min_gap_sort: [
    { stdin: '4\n-10 -3 4 1', expectedStdout: '3' },
    { stdin: '3\n7 100 7', expectedStdout: '0' },
  ],
  bank_f_robot_grid: [
    { stdin: 'LFFLF', expectedStdout: '-2 -1' },
    { stdin: 'RRRR', expectedStdout: '0 0' },
  ],
  bank_f_queue_sim: [
    { stdin: '3\n0 10\n1 5\n2 3', expectedStdout: '18' },
    { stdin: '2\n100 20\n200 15', expectedStdout: '215' },
  ],
  bank_f_sieve_count: [
    { stdin: '3\n2\n3\n100', expectedStdout: '1\n2\n25' },
  ],
  bank_f_safe_lcm: [
    { stdin: '2\n15 20\n7 13', expectedStdout: '60\n91' },
  ],
  bank_f_triple_sum: [
    { stdin: '5 15', expectedStdout: '1' },
    { stdin: '3 4', expectedStdout: '12' },
  ],
  bank_f_pythagorean_count: [
    { stdin: '5', expectedStdout: '1' },
    { stdin: '20', expectedStdout: '6' },
  ],
  bank_f_peak_valley: [
    { stdin: '1\n42', expectedStdout: 'YES' },
    { stdin: '4\n5 1 4 2', expectedStdout: 'YES' },
    { stdin: '4\n1 2 3 2', expectedStdout: 'NO' },
  ],
  bank_f_dedup_preserve: [
    { stdin: '5\n1 1 1 1 1', expectedStdout: '1' },
    { stdin: '5\n5 4 3 4 5', expectedStdout: '5 4 3' },
  ],
  icpc_c_campus_buses: [
    { stdin: '4 2\n10 20 30 40', expectedStdout: '60' },
    { stdin: '3 3\n5 8 2', expectedStdout: '8' },
    { stdin: '6 1\n1 2 3 4 5 6', expectedStdout: '21' },
  ],
  bank_c_cow_stalls: [
    { stdin: '4 2\n0 10 20 100', expectedStdout: '100' },
    { stdin: '5 5\n1 3 6 10 15', expectedStdout: '2' },
  ],
  bank_c_first_last_pos: [
    { stdin: '4 2\n5 5 5 5\n5\n1', expectedStdout: '0 3\n-1 -1' },
  ],
  bank_c_sliding_budget: [
    { stdin: '4 3\n5 6 7 8', expectedStdout: '0' },
    { stdin: '5 10\n2 2 2 2 2', expectedStdout: '5' },
  ],
  bank_c_distinct_window: [
    { stdin: '5 1\n4 4 4 2 2', expectedStdout: '3' },
    { stdin: '4 4\n1 2 3 4', expectedStdout: '4' },
  ],
  icpc_d_energy_grid: [
    { stdin: '4\n-5 -2 -9 -3', expectedStdout: '-2' },
    { stdin: '5\n1 2 3 4 5', expectedStdout: '15' },
    { stdin: '7\n2 -1 2 3 4 -5 6', expectedStdout: '11' },
  ],
  bank_c_diff_updates: [
    { stdin: '4 2\n1 4 10\n2 3 -4', expectedStdout: '10 6 6 10' },
  ],
  bank_c_interval_schedule: [
    { stdin: '4\n1 10\n2 3\n3 4\n4 5', expectedStdout: '3' },
  ],
  bank_c_greedy_coins: [
    { stdin: '4\n10 1 1 2', expectedStdout: '22' },
  ],
  bank_c_next_greater: [
    { stdin: '4\n1 2 3 4', expectedStdout: '2 3 4 -1' },
    { stdin: '4\n4 3 2 1', expectedStdout: '-1 -1 -1 -1' },
  ],
  bank_c_coord_compress: [
    { stdin: '4\n1000000000 -1000000000 0 0', expectedStdout: '3 1 2 2' },
  ],
  bank_c_bitmask_split: [
    { stdin: '4\n10 10 10 10', expectedStdout: '0' },
    { stdin: '3\n1 2 100', expectedStdout: '97' },
  ],
  bank_c_n_brackets: [
    { stdin: '1', expectedStdout: '()' },
    { stdin: '3', expectedStdout: '((()))\n(()())\n(())()\n()(())\n()()()' },
  ],
  bank_c_grid_bfs: [
    { stdin: '2 2\nS#\n#E', expectedStdout: '-1' },
    { stdin: '1 3\nS.E', expectedStdout: '2' },
  ],
  bank_c_components_dfs: [
    { stdin: '4 0', expectedStdout: '4' },
    { stdin: '4 3\n1 2\n2 3\n3 4', expectedStdout: '1' },
  ],
  bank_c_dijkstra_net: [
    { stdin: '3 1\n1 2 7', expectedStdout: '0 7 -1' },
    { stdin: '4 5\n1 2 10\n1 3 1\n3 2 2\n2 4 3\n3 4 20', expectedStdout: '0 3 1 6' },
  ],
  bank_c_floyd_hubs: [
    { stdin: '4 3 2\n1 2 2\n2 3 3\n1 3 10\n1 3\n1 4', expectedStdout: '5\n-1' },
  ],
  bank_c_dsu_roads: [
    { stdin: '3 2\n1 2\n1 2', expectedStdout: '2 2\n2 2' },
  ],
  bank_c_mst_fiber: [
    { stdin: '3 1\n1 2 5', expectedStdout: 'IMPOSSIBLE' },
    { stdin: '3 3\n1 2 10\n2 3 20\n1 3 5', expectedStdout: '15' },
  ],
  bank_c_tree_diameter: [
    { stdin: '1', expectedStdout: '0' },
    { stdin: '4\n1 2\n2 3\n3 4', expectedStdout: '3' },
  ],
  bank_c_subtree_sum: [
    { stdin: '4\n1 2\n2 3\n3 4', expectedStdout: '4 3 2 1' },
  ],
  bank_c_knapsack_01: [
    { stdin: '3 5\n6 100\n7 200\n8 300', expectedStdout: '0' },
    { stdin: '4 7\n1 1\n3 4\n4 5\n5 7', expectedStdout: '9' },
  ],
  bank_c_lis_length: [
    { stdin: '5\n5 4 3 2 1', expectedStdout: '1' },
    { stdin: '6\n1 3 2 4 3 5', expectedStdout: '4' },
  ],
  bank_c_interval_merge: [
    { stdin: '1\n50', expectedStdout: '0' },
    { stdin: '3\n10 20 30', expectedStdout: '90' },
  ],
  bank_c_bitmask_tsp: [
    { stdin: '3\n0 5 10\n5 0 2\n10 2 0', expectedStdout: '17' },
  ],
  bank_c_mod_pow: [
    { stdin: '2\n2 0\n2 30', expectedStdout: '1\n73741817' },
  ],
  bank_c_ncr_mod: [
    { stdin: '3\n6 3\n10 10\n20 10', expectedStdout: '20\n1\n184756' },
  ],
  bank_c_kmp_match: [
    { stdin: 'aaaaa\naa', expectedStdout: '4' },
    { stdin: 'abc\nd', expectedStdout: '0' },
  ],
  bank_c_trie_prefix: [
    { stdin: '3 2\napp\napple\nball\nap\ncat', expectedStdout: '2\n0' },
  ],
  bank_c_fenwick_sum: [
    { stdin: '4 3\n1 1 1 1\n2 1 4\n1 2 5\n2 1 4', expectedStdout: '4\n8' },
  ],
  bank_c_cross_orient: [
    { stdin: '2\n0 0 1 0 0 1\n0 0 1 0 5 0', expectedStdout: 'LEFT\nTOUCH' },
  ],
  icpc_e_tree_queries: [
    { stdin: '4 2\n1 2\n2 3\n3 4\n1 4\n2 3', expectedStdout: '3\n1' },
  ],
  icpc_e_network_hops: [
    { stdin: '4 2\n1 2\n3 4', expectedStdout: '-1' },
    { stdin: '5 5\n1 2\n2 4\n1 3\n3 5\n4 5', expectedStdout: '2' },
    { stdin: '1 0', expectedStdout: '0' },
  ],
  mock_u1: [
    { stdin: '4\n-3 -4 11 100', expectedStdout: '2 2' },
  ],
  mock_u2: [
    { stdin: '4\naaaa', expectedStdout: 'a' },
    { stdin: '5\nababa', expectedStdout: 'ababa' },
  ],
  mock_u3: [
    { stdin: '3\n1 2 3', expectedStdout: '-1' },
    { stdin: '3\n2 1 -1', expectedStdout: '0' },
  ],
  mock_u4: [
    { stdin: '3\n10 10 10', expectedStdout: '0' },
    { stdin: '3\n1 4 7', expectedStdout: '9' },
  ],
  mock_n1: [
    { stdin: '4 5\n1 2 3 4', expectedStdout: '4' },
  ],
  mock_n2: [
    { stdin: '3\n1 4\n4 7\n7 9', expectedStdout: '1' },
  ],
  mock_n3: [
    { stdin: '2 2\n..\n..', expectedStdout: '0' },
    { stdin: '2 2\n#.\n.#', expectedStdout: '2' },
  ],
  mock_n4: [
    { stdin: '2 5\n2 4', expectedStdout: '0' },
    { stdin: '2 4\n1 2', expectedStdout: '3' },
  ],
  mock_r1: [
    { stdin: '4\n5 5 5 5', expectedStdout: '1' },
    { stdin: '5\n1 2 3 4 5', expectedStdout: '5' },
  ],
  mock_r2: [
    { stdin: '3 2\n1 2\n2 3', expectedStdout: 'YES' },
  ],
  mock_r3: [
    { stdin: '3 2\n1 2 0\n2 3 0', expectedStdout: '0' },
    { stdin: '3 1\n1 2 0', expectedStdout: '-1' },
  ],
  mock_r4: [
    { stdin: '4 0\n1 -1 1 -1', expectedStdout: '4' },
  ],
  mock_f1: [
    { stdin: '4 4\n1 2\n2 3\n3 4\n4 1', expectedStdout: 'YES' },
  ],
  mock_f2: [
    { stdin: '4 3\n10 20 30 40\n2 1 4\n1 1 50\n2 1 4', expectedStdout: '10\n20' },
  ],
  mock_f3: [
    { stdin: '2 2\n*.\n..', expectedStdout: '0' },
    { stdin: '3\n...\n...\n...', expectedStdout: '6' },
  ],
  mock_f4: [
    { stdin: '3\n2\n9\n12', expectedStdout: '1\n6\n4' },
  ],
};
