// 1. Largest Element in Array
#include <iostream>
#include <vector>
using namespace std;

int largestElement(const vector<int>& arr) {
    int mx = arr[0];
    for (int i = 1; i < (int)arr.size(); i++) {
        if (arr[i] > mx) mx = arr[i];
    }
    return mx;
}

int main() {
    vector<int> arr = {3, 7, 2, 9, 5};
    cout << "Largest: " << largestElement(arr) << "\n";
    return 0;
}
