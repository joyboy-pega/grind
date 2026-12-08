// 8. Missing Number (from 0 to n)
#include <iostream>
#include <vector>
using namespace std;

int missingNumber(const vector<int>& arr) {
    int n = arr.size();
    int expected = n * (n + 1) / 2;
    int actual = 0;
    for (int x : arr) actual += x;
    return expected - actual;
}

int main() {
    vector<int> arr = {3, 0, 1};
    cout << "Missing: " << missingNumber(arr) << "\n";
    return 0;
}
