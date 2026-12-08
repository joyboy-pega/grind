// 11. Two Sum
#include <iostream>
#include <vector>
#include <unordered_map>
using namespace std;

vector<int> twoSum(const vector<int>& arr, int target) {
    unordered_map<int, int> seen;
    for (int i = 0; i < (int)arr.size(); i++) {
        int need = target - arr[i];
        if (seen.count(need)) return {seen[need], i};
        seen[arr[i]] = i;
    }
    return {-1, -1};
}

int main() {
    vector<int> arr = {2, 7, 11, 15};
    vector<int> ans = twoSum(arr, 9);
    cout << ans[0] << " " << ans[1] << "\n";
    return 0;
}
