// 9. Find Number Appearing Once
#include <iostream>
#include <vector>
using namespace std;

int singleNumber(const vector<int>& arr) {
    int ans = 0;
    for (int x : arr) ans ^= x;
    return ans;
}

int main() {
    vector<int> arr = {4, 1, 2, 1, 2};
    cout << "Single Number: " << singleNumber(arr) << "\n";
    return 0;
}
