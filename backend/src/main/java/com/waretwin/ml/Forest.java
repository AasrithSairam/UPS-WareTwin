package com.waretwin.ml;

import java.util.Arrays;
import java.util.Random;

public class Forest {
    private static class Node {
        int feature = -1;
        double threshold;
        double value;
        Node left, right;
    }

    private final Node[] trees;
    public final double[] importance;

    private Forest(Node[] trees, double[] importance) {
        this.trees = trees;
        this.importance = importance;
    }

    public static Forest train(double[][] x, double[] y, int nTrees, int maxDepth, int minLeaf, long seed) {
        Random rnd = new Random(seed);
        int n = x.length, p = x[0].length;
        double[] imp = new double[p];
        Node[] trees = new Node[nTrees];
        for (int t = 0; t < nTrees; t++) {
            int[] idx = new int[n];
            for (int i = 0; i < n; i++) idx[i] = rnd.nextInt(n);
            trees[t] = build(x, y, idx, 0, maxDepth, minLeaf, rnd, imp);
        }
        double total = Arrays.stream(imp).sum();
        if (total > 0) for (int i = 0; i < p; i++) imp[i] /= total;
        return new Forest(trees, imp);
    }

    private static Node build(double[][] x, double[] y, int[] idx, int depth, int maxDepth, int minLeaf, Random rnd, double[] imp) {
        int n = idx.length, p = x[0].length;
        double sum = 0;
        for (int i : idx) sum += y[i];
        Node node = new Node();
        node.value = sum / n;
        if (depth >= maxDepth || n < 2 * minLeaf) return node;

        int mtry = Math.max(1, (int) Math.ceil(p * 0.75));
        int[] feats = new int[p];
        for (int i = 0; i < p; i++) feats[i] = i;
        for (int i = p - 1; i > 0; i--) { int j = rnd.nextInt(i + 1); int tmp = feats[i]; feats[i] = feats[j]; feats[j] = tmp; }

        double bestGain = 1e-9, bestThr = 0;
        int bestFeat = -1;
        for (int k = 0; k < mtry; k++) {
            final int f = feats[k];
            Integer[] order = new Integer[n];
            for (int i = 0; i < n; i++) order[i] = idx[i];
            Arrays.sort(order, (a, b) -> Double.compare(x[a][f], x[b][f]));
            double left = 0;
            for (int i = 1; i < n; i++) {
                left += y[order[i - 1]];
                if (i < minLeaf || n - i < minLeaf) continue;
                double a = x[order[i - 1]][f], b = x[order[i]][f];
                if (a == b) continue;
                double right = sum - left;
                double gain = left * left / i + right * right / (n - i) - sum * sum / n;
                if (gain > bestGain) { bestGain = gain; bestFeat = f; bestThr = (a + b) / 2; }
            }
        }
        if (bestFeat < 0) return node;

        imp[bestFeat] += bestGain;
        int nl = 0;
        for (int i : idx) if (x[i][bestFeat] <= bestThr) nl++;
        int[] li = new int[nl], ri = new int[n - nl];
        int a = 0, b = 0;
        for (int i : idx) { if (x[i][bestFeat] <= bestThr) li[a++] = i; else ri[b++] = i; }
        node.feature = bestFeat;
        node.threshold = bestThr;
        node.left = build(x, y, li, depth + 1, maxDepth, minLeaf, rnd, imp);
        node.right = build(x, y, ri, depth + 1, maxDepth, minLeaf, rnd, imp);
        return node;
    }

    public double predict(double[] row) {
        double s = 0;
        for (Node t : trees) {
            Node n = t;
            while (n.feature >= 0) n = row[n.feature] <= n.threshold ? n.left : n.right;
            s += n.value;
        }
        return s / trees.length;
    }
}