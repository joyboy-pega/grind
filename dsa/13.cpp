// 13. Maximum Subarray Sum (Kadane's)
#include <iostream>
#include <vector>
using namespace std;

int maxSubArray(const vector<int>& arr) {
    int cur = arr[0], best = arr[0];
    for (int i = 1; i < (int)arr.size(); i++) {
        cur = max(arr[i], cur + arr[i]);
        best = max(best, cur);
    }
    return best;
}

int main() {
    vector<int> arr = {-2, 1, -3, 4, -1, 2, 1, -5, 4};
    cout << "Max Subarray Sum: " << maxSubArray(arr) << "\n";
    return 0;
}
