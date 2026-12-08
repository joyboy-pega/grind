// 7. Left Rotate Array by K
#include <iostream>
#include <vector>
#include <algorithm>
using namespace std;

void leftRotate(vector<int>& arr, int k) {
    int n = arr.size();
    if (n == 0) return;
    k %= n;
    reverse(arr.begin(), arr.begin() + k);
    reverse(arr.begin() + k, arr.end());
    reverse(arr.begin(), arr.end());
}

int main() {
    vector<int> arr = {1, 2, 3, 4, 5};
    leftRotate(arr, 2);
    for (int x : arr) cout << x << " ";
    cout << "\n";
    return 0;
}
