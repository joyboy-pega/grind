// 12. Best Time to Buy and Sell Stock
#include <iostream>
#include <vector>
using namespace std;

int maxProfit(const vector<int>& prices) {
    int minPrice = prices[0], best = 0;
    for (int i = 1; i < (int)prices.size(); i++) {
        if (prices[i] < minPrice) minPrice = prices[i];
        int profit = prices[i] - minPrice;
        if (profit > best) best = profit;
    }
    return best;
}

int main() {
    vector<int> prices = {7, 1, 5, 3, 6, 4};
    cout << "Max Profit: " << maxProfit(prices) << "\n";
    return 0;
}
