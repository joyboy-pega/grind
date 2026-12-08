// 15. Majority Element
#include <iostream>
#include <vector>
using namespace std;

int majorityElement(const vector<int>& arr) {
    int candidate = 0, count = 0;
    for (int x : arr) {
        if (count == 0) candidate = x;
        count += (x == candidate) ? 1 : -1;
    }
    return candidate;
}

int main() {
    vector<int> arr = {2, 2, 1, 1, 1, 2, 2};
    cout << "Majority Element: " << majorityElement(arr) << "\n";
    return 0;
}
