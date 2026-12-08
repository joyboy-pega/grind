// 10. Maximum Consecutive Ones
#include <iostream>
#include <vector>
using namespace std;

int maxConsecutiveOnes(const vector<int>& arr) {
    int cnt = 0, mx = 0;
    for (int x : arr) {
        if (x == 1) {
            cnt++;
            if (cnt > mx) mx = cnt;
        } else {
            cnt = 0;
        }
    }
    return mx;
}

int main() {
    vector<int> arr = {1, 1, 0, 1, 1, 1};
    cout << "Max Consecutive Ones: " << maxConsecutiveOnes(arr) << "\n";
    return 0;
}
